import android.os.SystemClock;
import android.view.InputDevice;
import android.view.InputEvent;
import android.view.MotionEvent;
import java.lang.reflect.Method;
import java.util.ArrayList;

/**
 * One contact from the emulator shell: tool (mouse, finger or stylus), button (primary or
 * secondary, for the mouse), ending (up or cancel), then points "x,y". The contact goes down on the
 * first point, moves through the others in steps and ends on the last. A point "x,y,released" is
 * reached in one move with no mouse button held, as after a lost button release. A point
 * "x,y,jump" is reached in one move too.
 *
 * "script tool step..." drives several contacts at once. Steps: d1@x,y puts contact 1 down, m1@x,y
 * moves it, u1 lifts it, c1 lifts it with the cancel flag (a second contact only), x cancels every
 * contact, w500 waits 500 ms. The first contact down is ACTION_DOWN and the others ACTION_POINTER_DOWN.
 */
public final class Contact {
  private static Object input;
  private static Method inject;
  private static int tool;
  private static int source;

  private static final ArrayList<int[]> contacts = new ArrayList<>();
  private static long started;

  public static void main(String[] args) throws Exception {
    Class<?> type = Class.forName("android.hardware.input.InputManagerGlobal");
    input = type.getMethod("getInstance").invoke(null);
    inject = type.getMethod("injectInputEvent", InputEvent.class, int.class);
    if (args[0].equals("script")) {
      script(args);
      return;
    }
    boolean mouse = args[0].equals("mouse");
    tool = mouse ? MotionEvent.TOOL_TYPE_MOUSE
        : args[0].equals("stylus") ? MotionEvent.TOOL_TYPE_STYLUS : MotionEvent.TOOL_TYPE_FINGER;
    source = mouse ? InputDevice.SOURCE_MOUSE
        : args[0].equals("stylus") ? InputDevice.SOURCE_STYLUS : InputDevice.SOURCE_TOUCHSCREEN;
    int button = !mouse ? 0
        : args[1].equals("secondary") ? MotionEvent.BUTTON_SECONDARY : MotionEvent.BUTTON_PRIMARY;
    int ending = args[2].equals("cancel") ? MotionEvent.ACTION_CANCEL : MotionEvent.ACTION_UP;
    long started = SystemClock.uptimeMillis();
    String[] point = args[3].split(",");
    float x = Float.parseFloat(point[0]), y = Float.parseFloat(point[1]);
    deliver(x, y, started, MotionEvent.ACTION_DOWN, button);
    Thread.sleep(150);
    for (int index = 4; index < args.length; index++) {
      point = args[index].split(",");
      float toX = Float.parseFloat(point[0]), toY = Float.parseFloat(point[1]);
      String kind = point.length > 2 ? point[2] : "";
      int held = kind.equals("released") ? 0 : button;
      int steps = kind.isEmpty() ? 10 : 1;
      for (int step = 1; step <= steps; step++) {
        deliver(x + (toX - x) * step / steps, y + (toY - y) * step / steps,
            started, MotionEvent.ACTION_MOVE, held);
        Thread.sleep(16);
      }
      x = toX;
      y = toY;
      Thread.sleep(250);
    }
    deliver(x, y, started, ending, 0);
  }

  private static void script(String[] args) throws Exception {
    boolean mouse = args[1].equals("mouse");
    tool = mouse ? MotionEvent.TOOL_TYPE_MOUSE
        : args[1].equals("stylus") ? MotionEvent.TOOL_TYPE_STYLUS : MotionEvent.TOOL_TYPE_FINGER;
    source = mouse ? InputDevice.SOURCE_MOUSE
        : args[1].equals("stylus") ? InputDevice.SOURCE_STYLUS : InputDevice.SOURCE_TOUCHSCREEN;
    int held = mouse ? MotionEvent.BUTTON_PRIMARY : 0;
    started = SystemClock.uptimeMillis();
    for (int i = 2; i < args.length; i++) {
      String step = args[i];
      char kind = step.charAt(0);
      if (kind == 'w') {
        Thread.sleep(Long.parseLong(step.substring(1)));
      } else if (kind == 'x') {
        send(MotionEvent.ACTION_CANCEL, 0, 0, 0);
        contacts.clear();
      } else if (kind == 'd' || kind == 'm') {
        String[] id = step.substring(1).split("@");
        String[] point = id[1].split(",");
        int number = Integer.parseInt(id[0]);
        float toX = Float.parseFloat(point[0]), toY = Float.parseFloat(point[1]);
        int at = find(number);
        if (kind == 'd') {
          contacts.add(new int[] {number, Math.round(toX), Math.round(toY)});
          int action = contacts.size() == 1 ? MotionEvent.ACTION_DOWN : MotionEvent.ACTION_POINTER_DOWN;
          send(action, contacts.size() - 1, 0, held);
        } else {
          float fromX = contacts.get(at)[1], fromY = contacts.get(at)[2];
          for (int part = 1; part <= 8; part++) {
            contacts.get(at)[1] = Math.round(fromX + (toX - fromX) * part / 8);
            contacts.get(at)[2] = Math.round(fromY + (toY - fromY) * part / 8);
            send(MotionEvent.ACTION_MOVE, 0, 0, held);
            Thread.sleep(16);
          }
        }
        Thread.sleep(150);
      } else if (kind == 'u' || kind == 'c') {
        int at = find(Integer.parseInt(step.substring(1)));
        boolean last = contacts.size() == 1;
        int action = last ? (kind == 'c' ? MotionEvent.ACTION_CANCEL : MotionEvent.ACTION_UP)
            : MotionEvent.ACTION_POINTER_UP;
        send(action, at, kind == 'c' && !last ? 0x20 : 0, 0);
        contacts.remove(at);
        Thread.sleep(150);
      } else {
        throw new IllegalArgumentException(step);
      }
    }
  }

  private static int find(int number) {
    for (int i = 0; i < contacts.size(); i++) {
      if (contacts.get(i)[0] == number) {
        return i;
      }
    }
    return -1;
  }

  private static void send(int action, int index, int flags, int buttons) throws Exception {
    int count = contacts.size();
    MotionEvent.PointerProperties[] properties = new MotionEvent.PointerProperties[count];
    MotionEvent.PointerCoords[] coords = new MotionEvent.PointerCoords[count];
    for (int i = 0; i < count; i++) {
      properties[i] = new MotionEvent.PointerProperties();
      properties[i].id = contacts.get(i)[0];
      properties[i].toolType = tool;
      coords[i] = new MotionEvent.PointerCoords();
      coords[i].x = contacts.get(i)[1];
      coords[i].y = contacts.get(i)[2];
      coords[i].pressure = 1;
      coords[i].size = 1;
    }
    boolean pointer = action == MotionEvent.ACTION_POINTER_DOWN || action == MotionEvent.ACTION_POINTER_UP;
    MotionEvent motion = MotionEvent.obtain(started, SystemClock.uptimeMillis(),
        pointer ? action | (index << MotionEvent.ACTION_POINTER_INDEX_SHIFT) : action, count,
        properties, coords, 0, buttons, 1, 1, 0, 0, source, flags);
    try {
      if (!Boolean.TRUE.equals(inject.invoke(input, motion, 2))) {
        throw new IllegalStateException("Android rejected action " + action);
      }
    } finally {
      motion.recycle();
    }
  }

  private static void deliver(float x, float y, long started, int action, int buttons)
      throws Exception {
    MotionEvent.PointerProperties pointer = new MotionEvent.PointerProperties();
    pointer.id = 0;
    pointer.toolType = tool;
    MotionEvent.PointerCoords coords = new MotionEvent.PointerCoords();
    coords.x = x;
    coords.y = y;
    coords.pressure = action == MotionEvent.ACTION_UP ? 0 : 1;
    coords.size = 1;
    MotionEvent motion = MotionEvent.obtain(
        started, SystemClock.uptimeMillis(), action, 1,
        new MotionEvent.PointerProperties[] {pointer}, new MotionEvent.PointerCoords[] {coords},
        0, buttons, 1, 1, 0, 0, source, 0);
    try {
      if (!Boolean.TRUE.equals(inject.invoke(input, motion, 2))) {
        throw new IllegalStateException("Android rejected action " + action);
      }
    } finally {
      motion.recycle();
    }
  }
}
