package rnbase.audit;

import android.app.UiAutomation;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.KeyEvent;
import android.view.accessibility.AccessibilityEvent;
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

    // The platform uiautomator runner owns the connection. Reuse it so both
    // event delivery and node queries observe the same installed app window.
    private UiAutomation automation() throws Exception {
        java.lang.reflect.Method method = getUiDevice().getClass()
                .getDeclaredMethod("getAutomatorBridge");
        method.setAccessible(true);
        Object bridge = method.invoke(getUiDevice());
        java.lang.reflect.Field field = Class.forName("com.android.uiautomator.core.UiAutomatorBridge")
                .getDeclaredField("mUiAutomation");
        field.setAccessible(true);
        return (UiAutomation) field.get(bridge);
    }

    private void change(AccessibilityNodeInfo original, int code, String step) throws Exception {
        AccessibilityEvent event;
        try {
            event = automation().executeAndWaitForEvent(() -> {
                try {
                    key(code);
                } catch (Exception error) {
                    throw new AssertionError(error);
                }
            }, candidate -> candidate.getEventType() == AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
                    && (candidate.getContentChangeTypes()
                            & AccessibilityEvent.CONTENT_CHANGE_TYPE_STATE_DESCRIPTION) != 0
                    && original.equals(candidate.getSource()), 4500);
        } catch (java.util.concurrent.TimeoutException timeout) {
            AccessibilityNodeInfo node = new Editor().read();
            assertEquals("editor identity after missing event", original, node);
            record(step + "-missing-event", node);
            throw new AssertionError("Missing editor state-description event at " + step, timeout);
        }
        AccessibilityNodeInfo source = event.getSource();
        assertNotNull("event source at " + step, source);
        assertEquals("same editor receiving event", original, source);
        JSONObject row = new JSONObject();
        row.put("step", step);
        row.put("source", source.getViewIdResourceName());
        row.put("focused", source.isFocused());
        row.put("type", event.getEventType());
        row.put("changes", event.getContentChangeTypes());
        CharSequence state = source.getStateDescription();
        row.put("stateDescription", state == null ? JSONObject.NULL : state.toString());
        Bundle status = new Bundle();
        status.putString("editorEvent", row.toString());
        getAutomationSupport().sendStatus(0, status);
    }

    private AccessibilityNodeInfo initialEditor(Editor editor) throws Exception {
        AccessibilityNodeInfo original = editor.read();
        assertNotNull("Combobox editor", original);
        if (!original.isFocused()) {
            assertTrue("focus editor", original.performAction(AccessibilityNodeInfo.ACTION_FOCUS));
        }
        expect(editor, original, "initial", null);
        return original;
    }

    private void terminalKey(int code) throws Exception {
        Editor editor = new Editor();
        AccessibilityNodeInfo original = initialEditor(editor);
        change(original, KeyEvent.KEYCODE_DPAD_DOWN, "open");
        expect(editor, original, "open", "Item 0");
        change(original, KeyEvent.KEYCODE_DPAD_DOWN, "before-key");
        expect(editor, original, "before-key", "Item 1");
        UiObject item = new UiObject(new UiSelector().packageName("com.rnbaseui.hoveraudit")
                .resourceId("option-1"));
        assertTrue("highlighted option exists", item.exists());
        change(original, code, "after-key");
        expect(editor, original, "after-key", null);
        assertTrue("popup options removed after key", item.waitUntilGone(4000));
    }

    public void testEnter() throws Exception { terminalKey(KeyEvent.KEYCODE_ENTER); }
    public void testSpace() throws Exception { terminalKey(KeyEvent.KEYCODE_SPACE); }
    public void testEscape() throws Exception { terminalKey(KeyEvent.KEYCODE_ESCAPE); }

    private void leaveList(boolean first) throws Exception {
        Editor editor = new Editor();
        AccessibilityNodeInfo original = initialEditor(editor);
        change(original, first ? KeyEvent.KEYCODE_DPAD_DOWN : KeyEvent.KEYCODE_DPAD_UP, "open");
        expect(editor, original, "open", first ? "Item 0" : "Item 11");
        change(original, first ? KeyEvent.KEYCODE_DPAD_UP : KeyEvent.KEYCODE_DPAD_DOWN, "edge");
        expect(editor, original, "edge", null);
        assertTrue("list stays open past the edge", new UiObject(new UiSelector()
                .packageName("com.rnbaseui.hoveraudit").resourceId("choice-list")).exists());
    }

    public void testFirstEdge() throws Exception { leaveList(true); }
    public void testLastEdge() throws Exception { leaveList(false); }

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
