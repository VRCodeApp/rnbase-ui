package rnbase.audit;

import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityNodeInfo;
import com.android.uiautomator.core.UiObject;
import com.android.uiautomator.core.UiSelector;
import com.android.uiautomator.testrunner.UiAutomatorTestCase;
import org.json.JSONObject;

/** Query the installed app through Android's accessibility client and inject hardware keys. */
public class ActiveOptionTest extends UiAutomatorTestCase {
    private static final class Editor extends UiObject {
        Editor() {
            super(new UiSelector().packageName("com.rnbaseui.hoveraudit").resourceId("combo-editor"));
        }

        AccessibilityNodeInfo read() {
            return findAccessibilityNodeInfo(2000);
        }
    }

    private void record(String step, AccessibilityNodeInfo node) throws Exception {
        JSONObject row = new JSONObject();
        row.put("step", step);
        row.put("id", node.getViewIdResourceName());
        row.put("label", node.getContentDescription());
        row.put("class", node.getClassName());
        row.put("editable", node.isEditable());
        row.put("focused", node.isFocused());
        CharSequence state = node.getStateDescription();
        row.put("stateDescription", state == null ? JSONObject.NULL : state.toString());
        Bundle status = new Bundle();
        status.putString("editorNode", row.toString());
        getAutomationSupport().sendStatus(0, status);
    }

    private void expect(Editor editor, AccessibilityNodeInfo original, String step, String label)
            throws Exception {
        long end = SystemClock.uptimeMillis() + 4000;
        AccessibilityNodeInfo node;
        do {
            node = editor.read();
            if (node != null && node.isFocused() && (label == null
                    ? node.getStateDescription() == null : label.contentEquals(
                            node.getStateDescription() == null ? "" : node.getStateDescription()))) {
                break;
            }
            SystemClock.sleep(100);
        } while (SystemClock.uptimeMillis() < end);
        assertNotNull(step, node);
        record(step, node);
        assertEquals("same accessibility node at " + step, original, node);
        assertEquals("accessible name at " + step, "Choices", node.getContentDescription().toString());
        assertTrue("input focus at " + step, node.isFocused());
        CharSequence state = node.getStateDescription();
        assertEquals("editor state at " + step, label, state == null ? null : state.toString());
    }

    private void key(int code) throws Exception {
        Process delivery = new ProcessBuilder("/system/bin/cmd", "input", "keyboard", "keyevent",
                Integer.toString(code)).start();
        assertEquals("keyboard delivery", 0, delivery.waitFor());
    }

    public void testEditor() throws Exception {
        Editor editor = new Editor();
        AccessibilityNodeInfo original = editor.read();
        assertNotNull("Combobox editor", original);
        if (!original.isFocused()) {
            assertTrue("focus editor", original.performAction(AccessibilityNodeInfo.ACTION_FOCUS));
        }
        expect(editor, original, "closed", null);
        key(KeyEvent.KEYCODE_DPAD_DOWN);
        expect(editor, original, "open-down", "Item 0");
        key(KeyEvent.KEYCODE_DPAD_DOWN);
        expect(editor, original, "move-down", "Item 1");
        key(KeyEvent.KEYCODE_DPAD_UP);
        expect(editor, original, "move-up", "Item 0");
        key(KeyEvent.KEYCODE_ESCAPE);
        expect(editor, original, "closed-after-down", null);
        key(KeyEvent.KEYCODE_DPAD_UP);
        expect(editor, original, "open-up", "Item 11");
        key(KeyEvent.KEYCODE_ESCAPE);
        expect(editor, original, "closed-after-up", null);
    }
}
