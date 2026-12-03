import type { ComponentRef } from "react";
import { codegenNativeCommands, type TextInput } from "react-native";

type Editor = ComponentRef<typeof TextInput>;
type Host = NonNullable<ReturnType<Editor["getNativeRef"]>>;

const commands = codegenNativeCommands<{
  setTextAndSelection: (
    host: Host,
    eventCount: number,
    text: string,
    selectionStart: number,
    selectionEnd: number,
  ) => void;
}>({ supportedCommands: ["setTextAndSelection"] });

export function setMountedEditorText(editor: Editor, eventCount: number, text: string) {
  const host = editor.getNativeRef();
  if (!host) throw new Error("The TextInput must be mounted before replacing its text");
  commands.setTextAndSelection(host, eventCount, text, text.length, text.length);
}
