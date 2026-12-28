package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.User;
import com.coffeeshop.app.security.AccountStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, Long> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    Optional<User> findByLoyaltyCode(String loyaltyCode);

    /** Serializes spending of bonuses by one customer until the transaction ends. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT u FROM User u WHERE u.id = :id")
    Optional<User> lockById(@Param("id") Long id);

    @Query("SELECT u FROM User u JOIN FETCH u.role LEFT JOIN FETCH u.coffeeShop LEFT JOIN FETCH u.company WHERE u.email = :email")
    Optional<User> findByEmailWithRole(@Param("email") String email);

    @Query("SELECT u FROM User u JOIN FETCH u.role " +
           "LEFT JOIN FETCH u.coffeeShop cs " +
           "LEFT JOIN FETCH cs.city " +
           "LEFT JOIN FETCH cs.status " +
           "WHERE u.email = :email")
    Optional<User> findByEmailWithDetails(@Param("email") String email);

    @Query("SELECT u FROM User u JOIN FETCH u.role " +
           "LEFT JOIN FETCH u.assignedShops s " +
           "LEFT JOIN FETCH s.city " +
           "LEFT JOIN FETCH s.status " +
           "WHERE u.email = :email")
    Optional<User> findByEmailWithAssignedShops(@Param("email") String email);

    @Query("SELECT u FROM User u JOIN FETCH u.role " +
           "LEFT JOIN FETCH u.coffeeShop cs " +
           "LEFT JOIN FETCH cs.city " +
           "LEFT JOIN FETCH cs.status " +
           "LEFT JOIN FETCH u.assignedShops s " +
           "LEFT JOIN FETCH s.city " +
           "LEFT JOIN FETCH s.status " +
           "WHERE u.email = :email")
    Optional<User> findByEmailWithDetailsAndAssignedShops(@Param("email") String email);

    @Query("SELECT u FROM User u JOIN FETCH u.role " +
           "LEFT JOIN FETCH u.assignedShops s " +
           "LEFT JOIN FETCH s.city " +
           "LEFT JOIN FETCH s.status " +
           "WHERE u.id = :id")
    Optional<User> findByIdWithAssignedShops(@Param("id") Long id);

    @Query("SELECT u FROM User u JOIN FETCH u.role LEFT JOIN FETCH u.coffeeShop")
    List<User> findAllWithRole();

    @Query("SELECT u FROM User u JOIN FETCH u.role LEFT JOIN FETCH u.coffeeShop WHERE u.company.id = :companyId ORDER BY u.email")
    List<User> findStaffByCompany(@Param("companyId") Long companyId);

    /** What every authenticated request needs to know about the account; see JwtAuthFilter. */
    @Query("SELECT new com.coffeeshop.app.security.AccountStatus(r.code, u.blockedAt, c.blockedAt, u.tokenVersion) " +
           "FROM User u JOIN u.role r LEFT JOIN u.company c WHERE u.email = :email")
    Optional<AccountStatus> findAccountStatus(@Param("email") String email);

    boolean existsByRoleCode(String roleCode);

    /** Empty strings and 0 mean "any": untyped null parameters are not portable to PostgreSQL. */
    @Query(value = "SELECT u FROM User u JOIN FETCH u.role r LEFT JOIN FETCH u.company c " +
                   "WHERE (:role = '' OR r.code = :role) AND (:companyId = 0L OR c.id = :companyId) " +
                   "AND (LOWER(u.email) LIKE :pattern OR LOWER(COALESCE(u.name, '')) LIKE :pattern " +
                   "OR COALESCE(u.phone, '') LIKE :pattern) ORDER BY u.id DESC",
           countQuery = "SELECT COUNT(u) FROM User u JOIN u.role r LEFT JOIN u.company c " +
                   "WHERE (:role = '' OR r.code = :role) AND (:companyId = 0L OR c.id = :companyId) " +
                   "AND (LOWER(u.email) LIKE :pattern OR LOWER(COALESCE(u.name, '')) LIKE :pattern " +
                   "OR COALESCE(u.phone, '') LIKE :pattern)")
    Page<User> search(@Param("pattern") String pattern, @Param("role") String role,
                      @Param("companyId") long companyId, Pageable pageable);

    /** Initializes assignedShops of users that are already loaded, in one query. */
    @Query("SELECT DISTINCT u FROM User u LEFT JOIN FETCH u.assignedShops WHERE u IN :users")
    List<User> fetchAssignedShops(@Param("users") Collection<User> users);
}
