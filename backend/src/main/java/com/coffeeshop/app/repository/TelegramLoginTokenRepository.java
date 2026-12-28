package com.coffeeshop.app.repository;

import com.coffeeshop.app.domain.TelegramLoginToken;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.Instant;

@Repository
public interface TelegramLoginTokenRepository extends JpaRepository<TelegramLoginToken, String> {

    @Modifying
    @Query("DELETE FROM TelegramLoginToken t WHERE t.expiresAt <= :now")
    void deleteExpired(@Param("now") Instant now);

    /** Returns 1 only for the caller that confirms a still pending token. */
    @Modifying
    @Query("UPDATE TelegramLoginToken t SET t.telegramId = :telegramId, t.telegramName = :name, t.confirmedAt = :now " +
           "WHERE t.tokenHash = :hash AND t.confirmedAt IS NULL AND t.expiresAt > :now")
    int confirm(@Param("hash") String hash, @Param("telegramId") long telegramId,
                @Param("name") String name, @Param("now") Instant now);

    /** Returns 1 only for the single caller that gets to use the token. */
    @Modifying
    @Query("DELETE FROM TelegramLoginToken t WHERE t.tokenHash = :hash AND t.confirmedAt IS NOT NULL")
    int consume(@Param("hash") String hash);
}
