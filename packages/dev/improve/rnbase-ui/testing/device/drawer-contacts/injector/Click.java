import android.app.UiAutomation;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Performs one accessibility click on the first node whose text or description matches, as an
 * accessibility service activates a control.
 *
 * <p>Usage: Click label
 */
public final class Click {
  public static void main(String[] args) throws Exception {
    // The accessibility client builds handlers on the main looper, which app_process leaves unset.
    Looper.prepareMainLooper();
    HandlerThread thread = new HandlerThread("click");
    thread.start();
    Class<?> connectionType = Class.forName("android.app.IUiAutomationConnection");
    Object connection =
        Class.forName("android.app.UiAutomationConnection").getConstructor().newInstance();
    UiAutomation automation =
        UiAutomation.class
            .getConstructor(Looper.class, connectionType)
            .newInstance(thread.getLooper(), connection);
    UiAutomation.class.getMethod("connect").invoke(automation);
    try {
      AccessibilityNodeInfo node = null;
      for (int attempt = 0; attempt < 50 && node == null; attempt++) {
        node = find(automation.getRootInActiveWindow(), args[0]);
        if (node == null) Thread.sleep(100);
      }
      while (node != null && !node.isClickable()) node = node.getParent();
      if (node == null || !node.performAction(AccessibilityNodeInfo.ACTION_CLICK)) {
        throw new IllegalStateException("No clickable node accepted " + args[0]);
      }
      // Stay connected while the app handles the action and moves focus.
      Thread.sleep(1500);
    } finally {
      UiAutomation.class.getMethod("disconnect").invoke(automation);
      thread.quit();
    }
  }

  private static AccessibilityNodeInfo find(AccessibilityNodeInfo node, String label) {
    if (node == null) return null;
    if (label.contentEquals(String.valueOf(node.getText()))
        || label.contentEquals(String.valueOf(node.getContentDescription()))) {
      return node;
    }
    for (int index = 0; index < node.getChildCount(); index++) {
      AccessibilityNodeInfo found = find(node.getChild(index), label);
      if (found != null) return found;
    }
    return null;
  }
}
