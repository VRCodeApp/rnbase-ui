import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.before(
        "import from @base-ui/utils/useRefWithInit",
        'import { useStableCallback } from "@base-ui/utils/useStableCallback";',
      );
      const body = module.body("export function useRegisterFieldControl");
      body.replace(
        "useIsoLayoutEffect ( ( ) => { const source = sourceRef . current ; if",
        `const register = useStableCallback((currentValue: FieldControlRegistration["value"]) => {
    const source = sourceRef.current;
    registerFieldControl(source, enabled ? {
      controlRef,
      getValue: getFormValueOverride,
      id,
      name,
      value: currentValue,
    } : undefined);
  });

  useIsoLayoutEffect(() => {
    register(value);
  }, [controlRef, enabled, getFormValueOverride, id, name, register, registerFieldControl, value]);`,
      );
      body.append("  return register;");
    });
  },
});
