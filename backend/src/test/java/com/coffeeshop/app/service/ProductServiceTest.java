package com.coffeeshop.app.service;

import com.coffeeshop.app.domain.Product;
import com.coffeeshop.app.domain.RefProductCategory;
import com.coffeeshop.app.dto.product.ProductDto;
import com.coffeeshop.app.repository.ProductRepository;
import com.coffeeshop.app.repository.RefProductCategoryRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import org.springframework.mock.web.MockMultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Optional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class ProductServiceTest {

    @Mock
    private ProductRepository productRepository;

    @Mock
    private RefProductCategoryRepository refProductCategoryRepository;

    @Mock
    private com.coffeeshop.app.repository.ToppingRepository toppingRepository;

    @Mock
    private FileStorageService fileStorageService;

    @InjectMocks
    private ProductService productService;

    private RefProductCategory coffeeCategory;
    private RefProductCategory teaCategory;

    private static final Long SHOP_ID = 1L;

    @BeforeEach
    void setUp() {
        coffeeCategory = RefProductCategory.builder().id(1L).code("COFFEE").nameRu("Кофе").nameEn("Coffee").build();
        teaCategory = RefProductCategory.builder().id(2L).code("TEA").nameRu("Чай").nameEn("Tea").build();
    }

    private Product buildProduct(Long id, String name, RefProductCategory category) {
        return Product.builder()
                .id(id).coffeeShop(com.coffeeshop.app.domain.CoffeeShop.builder().id(SHOP_ID).build()).name(name).category(category)
                .basePrice(BigDecimal.valueOf(500))
                .available(true)
                .build();
    }

    @Test
    void getAll_noCategory_returnsStoppedOnesToo() {
        Product p1 = buildProduct(1L, "Latte", coffeeCategory);
        Product p2 = buildProduct(2L, "Green Tea", teaCategory);
        p2.setAvailable(false);
        when(productRepository.findAllNotDeletedWithToppingsByShop(SHOP_ID)).thenReturn(List.of(p1, p2));

        List<ProductDto> result = productService.getAll(SHOP_ID, null);

        assertThat(result).extracting(ProductDto::isAvailable).containsExactly(true, false);
        verify(productRepository).findAllNotDeletedWithToppingsByShop(SHOP_ID);
    }

    @Test
    void getAll_withCategory_filtersCorrectly() {
        Product p1 = buildProduct(1L, "Latte", coffeeCategory);
        when(refProductCategoryRepository.findByCode("COFFEE")).thenReturn(Optional.of(coffeeCategory));
        when(productRepository.findAllNotDeletedWithToppingsByShop(SHOP_ID))
                .thenReturn(List.of(p1, buildProduct(2L, "Green Tea", teaCategory)));

        List<ProductDto> result = productService.getAll(SHOP_ID, "COFFEE");

        assertThat(result).hasSize(1);
        assertThat(result.get(0).getCategory()).isEqualTo("COFFEE");
    }

    @Test
    void stoppedToppings_areMarkedNotRemoved() {
        var type = com.coffeeshop.app.domain.RefToppingType.builder().code("MILK").nameRu("Молоко").build();
        var oat = com.coffeeshop.app.domain.Topping.builder().id(5L).name("Oat").type(type).price(BigDecimal.TEN).build();
        var soy = com.coffeeshop.app.domain.Topping.builder().id(6L).name("Soy").type(type).price(BigDecimal.TEN).build();
        Product latte = buildProduct(1L, "Latte", coffeeCategory);
        latte.setAvailableToppings(java.util.Set.of(oat, soy));
        when(productRepository.findAllNotDeletedWithToppingsByShop(SHOP_ID)).thenReturn(List.of(latte));
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(latte));
        when(toppingRepository.findStoppedIds(SHOP_ID)).thenReturn(java.util.Set.of(5L));

        for (ProductDto dto : List.of(productService.getAll(SHOP_ID, null).get(0), productService.getById(1L))) {
            assertThat(dto.getAvailableToppings()).hasSize(2)
                    .allMatch(topping -> topping.isAvailable() == topping.getId().equals(6L));
        }
    }

    @Test
    void getById_existingId_returnsDto() {
        Product product = buildProduct(1L, "Espresso", coffeeCategory);
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));

        ProductDto result = productService.getById(1L);

        assertThat(result.getId()).isEqualTo(1L);
        assertThat(result.getName()).isEqualTo("Espresso");
    }

    @Test
    void getById_missingId_throwsNoSuchElement() {
        when(productRepository.findByIdWithToppings(99L)).thenReturn(Optional.empty());

        assertThatThrownBy(() -> productService.getById(99L))
                .isInstanceOf(NoSuchElementException.class)
                .hasMessageContaining("99");
    }

    @Test
    void updateImage_existingProduct_updatesImagePath() throws IOException {
        Product product = buildProduct(1L, "Latte", coffeeCategory);
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        when(fileStorageService.store(any())).thenReturn("/uploads/products/abc.jpg");
        when(productRepository.save(any(Product.class))).thenReturn(product);

        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.jpg", "image/jpeg", "data".getBytes());

        ProductDto result = productService.updateImage(1L, file);

        assertThat(result.getImagePath()).isEqualTo("/uploads/products/abc.jpg");
        verify(productRepository).save(product);
    }

    @Test
    void updateImage_missingProduct_throwsNoSuchElement() {
        when(productRepository.findByIdWithToppings(99L)).thenReturn(Optional.empty());

        MockMultipartFile file = new MockMultipartFile(
                "file", "photo.jpg", "image/jpeg", "data".getBytes());

        assertThatThrownBy(() -> productService.updateImage(99L, file))
                .isInstanceOf(NoSuchElementException.class)
                .hasMessageContaining("99");
    }

    @Test
    void updateImageUrl_cloudinaryUrl_savesAndDeletesOldLocalFile() {
        Product product = buildProduct(1L, "Latte", coffeeCategory);
        product.setImagePath("/uploads/products/old.jpg");
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));
        String url = "https://res.cloudinary.com/demo/image/upload/v1/coffee-mvp/shop-1/products/latte.jpg";

        ProductDto result = productService.updateImageUrl(1L, url);

        assertThat(result.getImagePath()).isEqualTo(url);
        verify(productRepository).save(product);
        verify(fileStorageService).deleteIfExists("/uploads/products/old.jpg");
    }

    @Test
    void updateImageUrl_oldImageOnCloudinary_isNotDeletedLocally() {
        Product product = buildProduct(1L, "Latte", coffeeCategory);
        product.setImagePath("https://res.cloudinary.com/demo/image/upload/v1/old.jpg");
        when(productRepository.findByIdWithToppings(1L)).thenReturn(Optional.of(product));

        productService.updateImageUrl(1L, "https://res.cloudinary.com/demo/image/upload/v2/new.jpg");

        verify(fileStorageService, never()).deleteIfExists(any());
    }

    @Test
    void updateImageUrl_foreignUrl_throwsIllegalArgument() {
        assertThatThrownBy(() -> productService.updateImageUrl(1L, "https://evil.example.com/x.jpg"))
                .isInstanceOf(IllegalArgumentException.class);
        verify(productRepository, never()).save(any());
    }
}
