import android.accessibilityservice.AccessibilityServiceInfo;
import android.app.UiAutomation;
import android.os.HandlerThread;
import android.os.Looper;
import android.view.accessibility.AccessibilityNodeInfo;

/**
 * Prints the expansion, focus, checked and label state Android exposes for the nodes with the given test IDs.
 * `uiautomator dump` omits node actions, which carry React Native's expanded state.
 */
public final class NodeState {
  public static void main(String[] args) throws Exception {
    // app_process has no main looper, which the accessibility client needs.
    Looper.prepareMainLooper();
    HandlerThread thread = new HandlerThread("node-state");
    thread.start();
    Class<?> connection = Class.forName("android.app.UiAutomationConnection");
    UiAutomation automation = UiAutomation.class
        .getConstructor(Looper.class, Class.forName("android.app.IUiAutomationConnection"))
        .newInstance(thread.getLooper(), connection.getConstructor().newInstance());
    UiAutomation.class.getMethod("connect").invoke(automation);
    try {
      // Test IDs arrive as view ID resource names, which a client has to request.
      AccessibilityServiceInfo info = automation.getServiceInfo();
      info.flags |= AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
      automation.setServiceInfo(info);
      automation.waitForIdle(500, 5000);
      AccessibilityNodeInfo root = automation.getRootInActiveWindow();
      for (String id : args) print(root, id);
    } finally {
      UiAutomation.class.getMethod("disconnect").invoke(automation);
      thread.quit();
    }
  }

  private static String text(AccessibilityNodeInfo node) {
    if (node == null) return "";
    CharSequence own = node.getContentDescription() != null
        ? node.getContentDescription() : node.getText();
    if (own != null) return own.toString();
    StringBuilder children = new StringBuilder();
    for (int index = 0; index < node.getChildCount(); index++) children.append(text(node.getChild(index)));
    return children.toString();
  }

  private static void print(AccessibilityNodeInfo node, String id) {
    if (node == null) return;
    if (id.equals(node.getViewIdResourceName())) {
      java.util.List<AccessibilityNodeInfo.AccessibilityAction> actions = node.getActionList();
      String expanded = actions.contains(AccessibilityNodeInfo.AccessibilityAction.ACTION_COLLAPSE)
          ? "true" : actions.contains(AccessibilityNodeInfo.AccessibilityAction.ACTION_EXPAND)
          ? "false" : "none";
      AccessibilityNodeInfo label = node.getLabeledBy();
      CharSequence tooltip = node.getTooltipText();
      CharSequence name = node.getContentDescription() != null
          ? node.getContentDescription() : node.getText();
      System.out.println(id + " expanded=" + expanded + " focused=" + node.isFocused()
          + " enabled=" + node.isEnabled() + " checkable=" + node.isCheckable()
          + " checked=" + node.isChecked() + " name=" + (name == null ? "" : name)
          + " labeledBy=" + (label == null ? "" : label.getViewIdResourceName())
          + " labeledByText=" + (label == null ? "" : text(label))
          + " tooltip=" + (tooltip == null ? "" : tooltip));
    }
    for (int index = 0; index < node.getChildCount(); index++) print(node.getChild(index), id);
  }
}
