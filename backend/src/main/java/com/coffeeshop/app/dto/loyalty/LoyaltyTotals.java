package com.coffeeshop.app.dto.loyalty;

/**
 * Coffees counted on a bonus card.
 *
 * @param paid    paid for and handed out
 * @param pending paid ones in orders that are not handed out yet
 * @param free    already given for free, including orders in progress
 */
public record LoyaltyTotals(long paid, long pending, long free) {}
