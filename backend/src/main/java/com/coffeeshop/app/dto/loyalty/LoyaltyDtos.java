package com.coffeeshop.app.dto.loyalty;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public final class LoyaltyDtos {

    private LoyaltyDtos() {}

    /**
     * The customer's own card.
     *
     * @param code     number shown as a QR code
     * @param goal     paid coffees needed for a free one
     * @param progress paid coffees collected towards the next free one, 0..goal-1
     * @param rewards  free coffees available now
     * @param pending  coffees that will be added once their orders are handed out
     */
    public record MyCard(String code, int goal, long progress, long rewards, long pending) {}

    /** What staff see after scanning a card. */
    public record ScannedCard(String customerName, int goal, long progress, long rewards) {}

    public record ScanRequest(@NotBlank @Size(max = 20) String code) {}
}
