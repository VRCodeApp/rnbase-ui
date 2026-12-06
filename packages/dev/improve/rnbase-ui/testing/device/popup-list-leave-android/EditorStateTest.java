package rnbase.audit;

import android.os.Bundle;
import android.view.accessibility.AccessibilityNodeInfo;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;
import org.json.JSONObject;

/** Read the focused Combobox editor through Android's accessibility client. */
public class EditorStateTest extends UiAutomatorTestCase {
    private static final class Editor extends UiObject {
        Editor(String application) {
            super(new UiSelector().packageName(application).resourceId("trigger"));
        }

        AccessibilityNodeInfo read() {
            return findAccessibilityNodeInfo(3000);
        }
    }

    public void testRead() throws Exception {
        AccessibilityNodeInfo node = new Editor(getParams().getString("app")).read();
        assertNotNull("Combobox editor", node);
        JSONObject result = new JSONObject();
        result.put("focused", node.isFocused());
        result.put("editable", node.isEditable());
        result.put("id", node.getViewIdResourceName());
        CharSequence state = node.getStateDescription();
        result.put("stateDescription", state == null ? JSONObject.NULL : state.toString());
        Bundle status = new Bundle();
        status.putString("editorState", result.toString());
        getAutomationSupport().sendStatus(0, status);
    }
}
