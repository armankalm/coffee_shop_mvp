package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.AdminAction;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AdminActionRepository extends JpaRepository<AdminAction, Long> {
    Page<AdminAction> findAllByOrderByIdDesc(Pageable pageable);
    Page<AdminAction> findByCompanyIdOrderByIdDesc(Long companyId, Pageable pageable);
}
