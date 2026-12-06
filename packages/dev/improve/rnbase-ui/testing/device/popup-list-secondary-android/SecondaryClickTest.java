package rnbase.audit;

import android.graphics.Rect;
import android.os.Bundle;
import android.os.SystemClock;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;

/** Inject a real secondary mouse gesture at each measured native node. */
public class SecondaryClickTest extends UiAutomatorTestCase {
    private UiObject node(String id) {
        return new UiObject(new UiSelector().packageName(getParams().getString("app")).resourceId(id));
    }

    private void mouse(UiObject target, String button) throws Exception {
        assertTrue("mouse target visible: " + target.getSelector(), target.waitForExists(5000));
        Rect rect = target.getVisibleBounds();
        assertFalse("mouse target has visible bounds", rect.isEmpty());
        Bundle status = new Bundle();
        status.putString("mouseTarget", button + " " + target.getSelector() + " " + rect.toShortString());
        getAutomationSupport().sendStatus(0, status);
        Class.forName("MouseInput").getMethod("main", String[].class).invoke(null, (Object)
                new String[] {button, Integer.toString(rect.centerX()), Integer.toString(rect.centerY())});
        getUiDevice().waitForIdle(1000);
    }

    private void markBeforePrimary(String target) {
        Bundle status = new Bundle();
        status.putString("beforePrimary" + target, Long.toString(System.currentTimeMillis()));
        getAutomationSupport().sendStatus(0, status);
    }

    public void testSecondary() throws Exception {
        String name = getParams().getString("family");
        assertTrue("choose fixture", node("choose-" + name).click());
        UiObject trigger = node(name + "-trigger");
        UiObject item = node(name + "-item-2");
        UiObject popup = node(name + "-popup");

        mouse(trigger, "secondary");
        // Android's stock editor may open its own floating text menu on right click.
        UiObject autofill = new UiObject(new UiSelector().resourceId("android:id/title").text("Autofill"));
        if (name.equals("Combobox") && autofill.waitForExists(700)) {
            getUiDevice().pressBack();
            assertTrue("stock editor menu dismissed", autofill.waitUntilGone(3000));
        }
        assertFalse("secondary trigger must stay closed", popup.waitForExists(500));
        assertFalse("closed popup has no item", item.exists());

        markBeforePrimary("Trigger");
        mouse(trigger, "primary");
        assertTrue("primary opens popup", popup.waitForExists(5000));
        mouse(item, "secondary");
        SystemClock.sleep(200);
        assertTrue("secondary item keeps popup open", popup.exists());
        assertTrue("same item is visible", item.exists());

        markBeforePrimary("Item");
        mouse(item, "primary");
        assertTrue("primary item closes popup", popup.waitUntilGone(5000));
    }
}
