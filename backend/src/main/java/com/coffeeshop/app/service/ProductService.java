package com.coffeeshop.app.service;

import com.coffeeshop.app.domain.Product;
import com.coffeeshop.app.dto.product.ProductDto;
import com.coffeeshop.app.repository.ProductRepository;
import com.coffeeshop.app.repository.RefProductCategoryRepository;
import com.coffeeshop.app.repository.ToppingRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.Comparator;
import java.util.List;
import java.util.NoSuchElementException;
import java.util.Set;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class ProductService {

    private final ProductRepository productRepository;
    private final RefProductCategoryRepository refProductCategoryRepository;
    private final ToppingRepository toppingRepository;
    private final FileStorageService fileStorageService;

    public ProductService(ProductRepository productRepository,
                          RefProductCategoryRepository refProductCategoryRepository,
                          ToppingRepository toppingRepository,
                          FileStorageService fileStorageService) {
        this.productRepository = productRepository;
        this.refProductCategoryRepository = refProductCategoryRepository;
        this.toppingRepository = toppingRepository;
        this.fileStorageService = fileStorageService;
    }

    /** Products on the stop list are included with {@code available: false}: guests see them as sold out. */
    public List<ProductDto> getAll(Long shopId, String categoryCode) {
        if (categoryCode != null && refProductCategoryRepository.findByCode(categoryCode).isEmpty()) {
            throw new NoSuchElementException("Unknown category code: " + categoryCode);
        }
        Set<Long> stopped = toppingRepository.findStoppedIds(shopId);
        return productRepository.findAllNotDeletedWithToppingsByShop(shopId).stream()
                .filter(product -> categoryCode == null || categoryCode.equals(product.getCategory().getCode()))
                .sorted(Comparator.comparing(Product::getId))
                .map(product -> ProductDto.from(product, stopped)).collect(Collectors.toList());
    }

    public ProductDto getById(Long id) {
        Product product = productRepository.findByIdWithToppings(id)
                .orElseThrow(() -> new NoSuchElementException("Product not found: " + id));
        return toDto(product);
    }

    @Transactional
    public ProductDto updateImage(Long productId, MultipartFile file) throws IOException {
        Product product = productRepository.findByIdWithToppings(productId)
                .orElseThrow(() -> new NoSuchElementException("Product not found: " + productId));
        String oldImagePath = product.getImagePath();
        String imagePath = fileStorageService.store(file);
        product.setImagePath(imagePath);
        productRepository.save(product);
        if (oldImagePath != null) {
            fileStorageService.deleteIfExists(oldImagePath);
        }
        return toDto(product);
    }

    private ProductDto toDto(Product product) {
        return ProductDto.from(product, toppingRepository.findStoppedIds(product.getCoffeeShop().getId()));
    }

    /** Images are uploaded by the browser straight to Cloudinary; only its delivery URLs are accepted. */
    static final String CLOUDINARY_URL_PREFIX = "https://res.cloudinary.com/";

    /**
     * Stores the URL of an image the client already uploaded to Cloudinary
     * (folder {@code coffee-mvp/shop-<shopId>/products}). The old image is removed only when it is
     * kept by this server (local disk / Supabase); Cloudinary deletion needs the API secret.
     */
    @Transactional
    public ProductDto updateImageUrl(Long productId, String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith(CLOUDINARY_URL_PREFIX) || imageUrl.length() > 500) {
            throw new IllegalArgumentException("Image URL must be a Cloudinary delivery URL");
        }
        Product product = productRepository.findByIdWithToppings(productId)
                .orElseThrow(() -> new NoSuchElementException("Product not found: " + productId));
        String oldImagePath = product.getImagePath();
        product.setImagePath(imageUrl);
        productRepository.save(product);
        if (oldImagePath != null && !oldImagePath.startsWith(CLOUDINARY_URL_PREFIX)) {
            fileStorageService.deleteIfExists(oldImagePath);
        }
        return toDto(product);
    }
}
