import { definePatch } from "#patch";

export default definePatch({
  // The web inspector owns its DOM imports. The native variant has no browser runtime imports.
  preserveHostImports: true,
  native(root) {
    function readFunction(name: string) {
      const component = root.find({
        rule: { kind: "function_declaration", has: { field: "name", pattern: name } },
      });
      if (!component) throw new Error(`Missing upstream store inspector component: ${name}`);
      return component.text();
    }
    const useStoreInspectorStore = readFunction("useStoreInspectorStore");
    const getStringifyReplacer = readFunction("getStringifyReplacer");

    return `'use client';
import * as React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSyncExternalStore } from 'use-sync-external-store/shim';
import { NOOP } from '../empty';
import type { Store } from './Store';
import type { StoreInspectorPanel as WebStoreInspectorPanel, StoreInspectorProps } from './StoreInspector.js';

export type { StoreInspectorProps, StoreOwner } from './StoreInspector.js';

export function StoreInspector(props: StoreInspectorProps) {
  return process.env.NODE_ENV !== 'production' ? <NativeInspector {...props} /> : null;
}

function NativeInspector(props: StoreInspectorProps) {
  const { title, additionalData, defaultOpen = false } = props;
  const store = useStoreInspectorStore(props);
  const [open, setOpen] = React.useState(defaultOpen);

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Toggle store inspector"
        accessibilityState={{ expanded: open }}
        style={styles.button}
        onPress={(event) => {
          event.stopPropagation();
          setOpen((previous) => !previous);
        }}
      >
        <Text>Inspect store</Text>
      </Pressable>
      <StoreInspectorPanel
        anchorElement={null}
        store={store}
        title={title}
        additionalData={additionalData}
        open={open}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

${useStoreInspectorStore}

type PanelProps = Parameters<typeof WebStoreInspectorPanel>[0];

export function StoreInspectorPanel(props: PanelProps) {
  return process.env.NODE_ENV !== 'production' && props.open ? <NativePanel {...props} /> : null;
}

function NativePanel({ store, title = 'Store Inspector', additionalData, onClose }: PanelProps) {
  const state = useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
  const { context } = store as Store<unknown> & { context?: object };
  const hasContext = Object.keys(context ?? {}).length > 0;

  return (
    <View style={styles.panel}>
      <Text accessibilityRole="header" style={styles.heading}>{title}</Text>
      <View style={styles.actions}>
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => {
            console.log({
              state: store.state,
              ...(hasContext && { context }),
              ...(additionalData !== undefined && { additionalData }),
            });
          }}
        >
          <Text>Log to console</Text>
        </Pressable>
        {onClose && (
          <Pressable accessibilityRole="button" style={styles.button} onPress={onClose}>
            <Text>Close store inspector</Text>
          </Pressable>
        )}
      </View>
      <ScrollView style={styles.content}>
        <Text style={styles.heading}>State</Text>
        <Text selectable>{formatValue(state)}</Text>
        {hasContext && (
          <>
            <Text style={styles.heading}>Context</Text>
            <Text selectable>{formatValue(context)}</Text>
          </>
        )}
        {additionalData !== undefined && (
          <>
            <Text style={styles.heading}>Additional data</Text>
            <Text selectable>{formatValue(additionalData)}</Text>
          </>
        )}
      </ScrollView>
    </View>
  );
}

function formatValue(value: unknown) {
  const replace = getStringifyReplacer();
  const expanded = new WeakSet<object>();
  return JSON.stringify(value, function (key, item: unknown) {
    const serialized = replace.call(this, key, item);
    // Let the upstream replacer label real cycles before collapsing repeated subtrees.
    if (serialized !== null && typeof serialized === 'object' && item !== null && typeof item === 'object') {
      // Some native host handles expose native methods without the Fabric DOM fields.
      // Expanding a handle can lead back into the inspector's own rendered text.
      const host = item as { measure?: unknown; setNativeProps?: unknown };
      if (typeof host.measure === 'function' && typeof host.setNativeProps === 'function') {
        return '[Native host]';
      }
      if (expanded.has(item)) return '[shared reference]';
      expanded.add(item);
    }
    return serialized;
  }, 2);
}

// Fabric element handles expose these fields without requiring the browser DOM helper.
function isElement(value: unknown): value is { tagName: string; id?: string } {
  if (typeof value !== 'object' || value === null) return false;
  const host = value as { nodeType?: number; getRootNode?: unknown; tagName?: string };
  return host.nodeType === 1 && typeof host.getRootNode === 'function' && typeof host.tagName === 'string';
}

${getStringifyReplacer}

const styles = StyleSheet.create({
  panel: { padding: 8, backgroundColor: '#fff', borderWidth: 1, borderColor: '#c5cbd3', borderRadius: 6 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { alignSelf: 'flex-start', padding: 8, backgroundColor: '#e7edf6', borderRadius: 4 },
  heading: { fontWeight: 'bold' },
  content: { maxHeight: 280, marginTop: 8 },
});
`;
  },
});
