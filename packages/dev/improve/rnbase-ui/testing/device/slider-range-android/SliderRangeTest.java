package rnbase.audit;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.accessibility.AccessibilityNodeInfo;
import android.view.accessibility.AccessibilityNodeInfo.RangeInfo;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;
import org.json.JSONObject;

/** Retain the accessibility service's thumb node across Android keyboard events. */
public class SliderRangeTest extends UiAutomatorTestCase {
    private static final class Thumb extends UiObject {
        Thumb(String application) {
            super(new UiSelector().packageName(application).resourceId("thumb"));
        }

        AccessibilityNodeInfo read() {
            return findAccessibilityNodeInfo(3000);
        }
    }

    private static JSONObject range(AccessibilityNodeInfo node) throws Exception {
        RangeInfo range = node.getRangeInfo();
        assertNotNull("Adjustable range", range);
        return new JSONObject().put("type", range.getType()).put("min", range.getMin())
                .put("max", range.getMax()).put("current", range.getCurrent())
                .put("focused", node.isFocused()).put("class", node.getClassName().toString());
    }

    private static void key(String code) throws Exception {
        Process command = new ProcessBuilder("/system/bin/cmd", "input", "keyboard", "keyevent", code).start();
        assertEquals("Android key injection", 0, command.waitFor());
    }

    public void testRange() throws Exception {
        Thumb thumb = new Thumb(getParams().getString("app"));
        AccessibilityNodeInfo original = thumb.read();
        assertNotNull("Mounted Slider thumb", original);
        JSONObject observations = new JSONObject().put("initial", range(original));
        key("KEYCODE_TAB");
        long deadline = SystemClock.uptimeMillis() + 3000;
        do {
            assertTrue("Refresh after Tab", original.refresh());
            if (original.isFocused()) break;
            SystemClock.sleep(25);
        } while (SystemClock.uptimeMillis() < deadline);
        observations.put("tab", range(original));
        key(getParams().getString("key"));
        // Wait for the native key, JS callback, Fabric commit and accessibility cache invalidation.
        // A registration fault can legitimately leave the reported numeric value unchanged.
        getUiDevice().waitForIdle(2000);
        SystemClock.sleep(200);
        AccessibilityNodeInfo current = thumb.read();
        assertNotNull("Thumb after the adjustment", current);
        observations.put("sameNode", original.equals(current)).put("after", range(current));
        assertTrue("Refresh after the adjustment", original.refresh());
        observations.put("refreshed", range(original));
        Bundle status = new Bundle();
        status.putString("sliderRange", observations.toString());
        getAutomationSupport().sendStatus(0, status);
    }
}
