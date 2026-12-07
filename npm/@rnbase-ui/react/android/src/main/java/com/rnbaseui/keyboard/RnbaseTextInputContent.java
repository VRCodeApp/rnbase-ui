package com.rnbaseui.keyboard;

import android.annotation.TargetApi;
import android.content.ClipDescription;
import android.os.Build;
import android.util.SparseArray;
import android.view.ContentInfo;
import android.view.OnReceiveContentListener;
import android.view.View;
import java.lang.ref.WeakReference;
import java.util.WeakHashMap;

/** Routes the single platform receive-content listener by source on a stock editor. */
@TargetApi(Build.VERSION_CODES.S)
final class RnbaseTextInputContent implements OnReceiveContentListener {
  private static final WeakHashMap<View, WeakReference<RnbaseTextInputContent>> owners = new WeakHashMap<>();
  private final String[] mimeTypes = { ClipDescription.MIMETYPE_TEXT_PLAIN };
  private final SparseArray<OnReceiveContentListener> listeners = new SparseArray<>();

  static Runnable register(View editor, int source, OnReceiveContentListener listener) {
    WeakReference<RnbaseTextInputContent> ref = owners.get(editor);
    RnbaseTextInputContent owner = ref == null ? null : ref.get();
    if (owner == null || editor.getReceiveContentMimeTypes() != owner.mimeTypes) {
      if (editor.getReceiveContentMimeTypes() != null) return null;
      owner = new RnbaseTextInputContent();
      editor.setOnReceiveContentListener(owner.mimeTypes, owner);
      if (editor.getReceiveContentMimeTypes() != owner.mimeTypes) {
        editor.setOnReceiveContentListener(null, null);
        return null;
      }
      owners.put(editor, new WeakReference<>(owner));
    }
    return owner.add(editor, source, listener);
  }

  private Runnable add(View editor, int source, OnReceiveContentListener listener) {
    if (listeners.get(source) != null) return null;
    listeners.put(source, listener);
    return () -> {
      if (listeners.get(source) != listener) return;
      listeners.remove(source);
      if (listeners.size() != 0) return;
      WeakReference<RnbaseTextInputContent> ref = owners.get(editor);
      if (ref != null && ref.get() == this) owners.remove(editor);
      if (editor.getReceiveContentMimeTypes() == mimeTypes) {
        editor.setOnReceiveContentListener(null, null);
      }
    };
  }

  @Override
  public ContentInfo onReceiveContent(View view, ContentInfo content) {
    OnReceiveContentListener listener = listeners.get(content.getSource());
    return listener == null ? content : listener.onReceiveContent(view, content);
  }
}
