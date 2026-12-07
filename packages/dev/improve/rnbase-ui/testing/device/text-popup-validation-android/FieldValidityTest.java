package rnbase.audit;

import android.os.Bundle;
import android.view.accessibility.AccessibilityNodeInfo;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;
import org.json.JSONObject;

/** Read the stock editor through Android's accessibility service at each validation checkpoint. */
public class FieldValidityTest extends UiAutomatorTestCase {
    private static final class Editor extends UiObject {
        Editor(String app) {
            super(new UiSelector().packageName(app).resourceId("editor"));
        }

        AccessibilityNodeInfo read() {
            return findAccessibilityNodeInfo(3000);
        }
    }

    public void testEditor() throws Exception {
        AccessibilityNodeInfo node = new Editor(getParams().getString("app")).read();
        assertNotNull("Mounted editor", node);
        assertTrue("Expected an editable input", node.isEditable());
        JSONObject result = new JSONObject()
                .put("class", node.getClassName())
                .put("contentInvalid", node.isContentInvalid())
                .put("error", node.getError() == null ? JSONObject.NULL : node.getError().toString())
                .put("focused", node.isFocused());
        Bundle status = new Bundle();
        status.putString("fieldValidity", result.toString());
        getAutomationSupport().sendStatus(0, status);
    }
}
