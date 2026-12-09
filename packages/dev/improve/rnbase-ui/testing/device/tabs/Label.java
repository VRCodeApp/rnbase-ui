import android.app.UiAutomation;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Prints what an accessibility service sees on the node with the given resource id: its role
 * description, its own name and the text of the node that labels it.
 *
 * <p>Usage: Label resource-id
 */
public final class Label {
  public static void main(String[] args) throws Exception {
    // The accessibility client builds handlers on the main looper, which app_process leaves unset.
    Looper.prepareMainLooper();
    HandlerThread thread = new HandlerThread("label");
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
      for (int attempt = 0; attempt < 100 && node == null; attempt++) {
        node = find(automation.getRootInActiveWindow(), args[0]);
        if (node == null) Thread.sleep(100);
      }
      if (node == null) throw new IllegalStateException("No node with id " + args[0]);
      AccessibilityNodeInfo label = node.getLabeledBy();
      System.out.println("class=" + node.getClassName());
      System.out.println(
          "roleDescription=" + node.getExtras().getCharSequence("AccessibilityNodeInfo.roleDescription"));
      System.out.println("text=" + node.getText());
      System.out.println("description=" + node.getContentDescription());
      System.out.println("labeledBy=" + (label == null ? null : label.getText()));
    } finally {
      UiAutomation.class.getMethod("disconnect").invoke(automation);
      thread.quit();
    }
  }

  private static AccessibilityNodeInfo find(AccessibilityNodeInfo node, String id) {
    if (node == null) return null;
    if (id.equals(node.getViewIdResourceName())) return node;
    for (int index = 0; index < node.getChildCount(); index++) {
      AccessibilityNodeInfo found = find(node.getChild(index), id);
      if (found != null) return found;
    }
    return null;
  }
}
