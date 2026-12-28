package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.Company;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface CompanyRepository extends JpaRepository<Company, Long> {

    interface CompanyStats {
        Company getCompany();
        long getShopCount();
        long getStaffCount();
    }

    @Query("SELECT c AS company, " +
           "(SELECT COUNT(s) FROM CoffeeShop s WHERE s.company = c) AS shopCount, " +
           "(SELECT COUNT(u) FROM User u WHERE u.company = c) AS staffCount " +
           "FROM Company c ORDER BY c.name")
    List<CompanyStats> findAllWithStats();

    Optional<Company> findByNameIgnoreCase(String name);
}
