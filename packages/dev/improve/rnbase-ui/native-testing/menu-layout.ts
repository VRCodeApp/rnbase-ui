import { fireEvent, screen } from "@testing-library/react-native";
import type { ComponentRef } from "react";
import type { View } from "react-native";

export function measureMenuTrigger(trigger: ComponentRef<typeof View>) {
  return jest.spyOn(trigger, "measureInWindow").mockImplementation((receive) => {
    receive(40, 80, 80, 32);
  });
}

export function layoutMenu(id: string) {
  return fireEvent.layout(screen.getByTestId(id), {
    x: 0,
    y: 0,
    width: 150,
    height: 128,
  });
}
