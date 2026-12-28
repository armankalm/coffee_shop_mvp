package com.coffeeshop.app.service.board;

import java.util.Set;

/** Someone lost access to these shops: their live boards must reconnect and be authorized again. */
public record StaffAccessChangedEvent(Set<Long> shopIds) {
}
