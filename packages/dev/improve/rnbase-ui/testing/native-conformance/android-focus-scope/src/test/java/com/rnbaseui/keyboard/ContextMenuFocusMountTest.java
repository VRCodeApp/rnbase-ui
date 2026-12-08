package com.rnbaseui.keyboard;

import static org.junit.Assert.assertSame;
import static org.robolectric.Shadows.shadowOf;

import android.app.Activity;
import android.os.Looper;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import java.time.Duration;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;

/** Fabric can run the popup focus command before it mounts the popup View. */
@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, manifest = Config.NONE)
public class ContextMenuFocusMountTest {
  private static final int SURFACE = 160;
  private static final int POPUP = 178;

  @Test public void focusesAPopupThatMountsAfterTheCommand() {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Window window = new Window(controller.setup().visible().windowFocusChanged(true).get());
      window.focus.focusPopup(POPUP, POPUP, 1);
      View popup = window.mountPopup();
      advanceFrames();
      assertSame(popup, window.host.findFocus());
    }
  }

  @Test public void forgetsAnUnmountedPopupWhenTheHostDetaches() {
    try (var controller = Robolectric.buildActivity(Activity.class)) {
      Window window = new Window(controller.setup().visible().windowFocusChanged(true).get());
      window.focus.focusPopup(POPUP, POPUP, 1);
      window.focus.detach();
      window.mountPopup();
      advanceFrames();
      assertSame(window.surface, window.host.findFocus());
    }
  }

  private static void advanceFrames() {
    shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(1));
  }

  private static final class Window {
    final FrameLayout host;
    final View surface;
    final RnbaseContextMenuFocus focus;

    Window(Activity activity) {
      host = new FrameLayout(activity);
      surface = focusable(activity, SURFACE);
      host.addView(surface, new ViewGroup.LayoutParams(100, 100));
      activity.setContentView(host);
      advanceFrames();
      surface.requestFocus();
      focus = new RnbaseContextMenuFocus(host);
      focus.attach();
    }

    View mountPopup() {
      View popup = focusable(host.getContext(), POPUP);
      host.addView(popup, new ViewGroup.LayoutParams(100, 100));
      return popup;
    }

    private static View focusable(android.content.Context context, int id) {
      View view = new View(context);
      view.setId(id);
      view.setFocusable(true);
      view.setFocusableInTouchMode(true);
      return view;
    }
  }
}
