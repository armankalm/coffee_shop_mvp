package com.coffeeshop.app.service;

import com.coffeeshop.app.domain.CoffeeShop;
import com.coffeeshop.app.dto.shop.CoffeeShopDto;
import com.coffeeshop.app.repository.CoffeeShopRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalTime;
import java.time.ZoneId;
import java.util.List;
import java.util.Map;
import java.util.NoSuchElementException;
import java.util.stream.Collectors;

@Service
@Transactional(readOnly = true)
public class CoffeeShopService {

    private final CoffeeShopRepository coffeeShopRepository;
    private final ZoneId businessZone;

    public CoffeeShopService(CoffeeShopRepository coffeeShopRepository,
                             @Value("${app.order.timezone:Asia/Almaty}") String businessZoneId) {
        this.coffeeShopRepository = coffeeShopRepository;
        this.businessZone = ZoneId.of(businessZoneId);
    }

    public Map<String, List<CoffeeShopDto>> getAllGroupedByCity() {
        LocalTime now = LocalTime.now(businessZone);
        return coffeeShopRepository.findAllVisibleWithDetails().stream()
                .map(shop -> CoffeeShopDto.from(shop, now))
                .collect(Collectors.groupingBy(dto -> dto.getCity().getName()));
    }

    public CoffeeShopDto getById(Long id) {
        CoffeeShop shop = coffeeShopRepository.findByIdWithDetails(id)
                .orElseThrow(() -> new NoSuchElementException("Coffee shop not found: " + id));
        return CoffeeShopDto.from(shop, LocalTime.now(businessZone));
    }

    public List<CoffeeShopDto> search(String query) {
        LocalTime now = LocalTime.now(businessZone);
        return coffeeShopRepository.searchByNameOrCityOrAddress(query)
                .stream()
                .map(shop -> CoffeeShopDto.from(shop, now))
                .collect(Collectors.toList());
    }
}
