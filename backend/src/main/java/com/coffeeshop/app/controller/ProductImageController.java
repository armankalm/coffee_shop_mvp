package com.coffeeshop.app.controller;

import com.coffeeshop.app.service.audit.Audited;
import com.coffeeshop.app.service.audit.Audited.Target;
import com.coffeeshop.app.dto.product.ProductDto;
import com.coffeeshop.app.service.NetworkAccessGuard;
import com.coffeeshop.app.service.ProductService;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;

@RestController
@RequestMapping("/api/products")
public class ProductImageController {

    private final ProductService productService;
    private final NetworkAccessGuard networkAccess;

    public ProductImageController(ProductService productService, NetworkAccessGuard networkAccess) {
        this.productService = productService;
        this.networkAccess = networkAccess;
    }

    @PostMapping(value = "/{id}/image", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Фото товара", target = Target.PRODUCT)
    public ResponseEntity<ProductDto> uploadImage(
            Authentication authentication,
            @PathVariable Long id,
            @RequestParam("file") MultipartFile file) throws IOException {
        networkAccess.requireProduct(authentication.getName(), id);
        return ResponseEntity.ok(productService.updateImage(id, file));
    }

    public record ImageUrlRequest(String imageUrl) {}

    /** Saves the Cloudinary URL of an image uploaded directly from the browser. */
    @PutMapping(value = "/{id}/image-url", consumes = MediaType.APPLICATION_JSON_VALUE)
    @PreAuthorize("hasAnyRole('MANAGER', 'ADMIN')")
    @Audited(value = "Фото товара", target = Target.PRODUCT)
    public ResponseEntity<ProductDto> setImageUrl(
            Authentication authentication,
            @PathVariable Long id, @RequestBody ImageUrlRequest request) {
        networkAccess.requireProduct(authentication.getName(), id);
        return ResponseEntity.ok(productService.updateImageUrl(id, request.imageUrl()));
    }
}
