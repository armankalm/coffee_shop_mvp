package com.coffeeshop.app.service.audit;

import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/** Readable state of an object at one moment: field title to value, empty values as "". */
record Snapshot(Long companyId, String name, Map<String, String> fields) {

    /** One changed field per line; either side is null when the object does not exist. */
    static String diff(Snapshot before, Snapshot after) {
        Map<String, String> old = before == null ? Map.of() : before.fields();
        Map<String, String> now = after == null ? Map.of() : after.fields();
        Set<String> titles = new LinkedHashSet<>(old.keySet());
        titles.addAll(now.keySet());
        List<String> lines = new ArrayList<>();
        for (String title : titles) {
            String was = old.getOrDefault(title, "");
            String is = now.getOrDefault(title, "");
            if (was.equals(is)) continue;
            lines.add(title + ": " + (before == null ? is : after == null ? was : dash(was) + " → " + dash(is)));
        }
        return String.join("\n", lines);
    }

    private static String dash(String value) {
        return value.isEmpty() ? "—" : value;
    }
}
