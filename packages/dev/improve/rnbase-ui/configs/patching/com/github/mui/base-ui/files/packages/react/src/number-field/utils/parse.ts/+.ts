import { definePatch, editStatements } from "#patch";

export default definePatch({
  native(root) {
    return editStatements(root, (module) => {
      module.body("function getDecimalSeparator").before(
        "return",
        `
        const plain = getFormatter(locale, { numberingSystem, useGrouping: false });
        if (typeof plain.formatToParts !== 'function') {
          return plain.format(0.1).slice(plain.format(0).length, -plain.format(1).length);
        }
      `,
      );
      module.body("function formatPartsOf").before(
        "return",
        `
        if (typeof formatter.formatToParts !== 'function') {
          return nativeEditingSymbols(values, locale, options);
        }
      `,
      );
      module.before(
        "function formatPartsOf",
        `
        // Hermes versions with format() alone can still supply the symbols the editor needs.
        function nativeEditingSymbols(
          values: number[],
          locale?: Intl.LocalesArgument,
          options?: Intl.NumberFormatOptions,
        ): Intl.NumberFormatPart[] {
          const numberingSystem = options?.numberingSystem;
          const digits = getLocaleDigits(locale, options);
          const parts: Intl.NumberFormatPart[] = [
            { type: 'decimal', value: getDecimalSeparator(locale, numberingSystem) },
          ];

          // Integer precision exposes just the group separator between two digits, even
          // when a currency uses a different grouping convention from ordinary numbers.
          const integer = getFormatter(locale, {
            ...options, notation: 'standard', minimumFractionDigits: 0, maximumFractionDigits: 0,
            minimumSignificantDigits: undefined, maximumSignificantDigits: undefined,
          });
          const grouped = Array.from(integer.format(1111111));
          const firstDigit = grouped.findIndex((char) => digits.includes(char));
          const lastDigit = grouped.findLastIndex((char) => digits.includes(char));
          const group = grouped.slice(firstDigit + 1, lastDigit).filter((char) => !digits.includes(char))[0];
          if (group && options?.notation !== 'scientific' && options?.notation !== 'engineering') {
            parts.push({ type: 'group', value: group });
          }

          if (options?.notation === 'scientific' || options?.notation === 'engineering') {
            const scientific = getFormatter(locale, { numberingSystem, notation: 'scientific' });
            const sample = scientific.format(1000).replace(FORMAT_CONTROL_GLOBAL_RE, '');
            if (sample.startsWith(digits[1]) && sample.endsWith(digits[3])) {
              parts.push({ type: 'exponentSeparator', value: sample.slice(digits[1].length, -digits[3].length) });
            }
          }

          const style = options?.style;
          if (style === 'currency' || style === 'unit' || style === 'percent') {
            // Keep plural labels, their internal punctuation and spacing. Standard notation
            // avoids admitting a compact suffix that cannot be parsed back into a number.
            const labels = getFormatter(locale, { ...options, notation: 'standard', signDisplay: 'never' });
            const type = style === 'percent' ? 'percentSign' : style;
            for (const value of values) {
              const chars = Array.from(labels.format(value).replace(FORMAT_CONTROL_GLOBAL_RE, ''));
              const start = chars.findIndex((char) => digits.includes(char));
              if (start === -1) continue;
              const end = chars.findLastIndex((char) => digits.includes(char));
              for (const affix of [chars.slice(0, start).join(''), chars.slice(end + 1).join('')]) {
                const label = affix.trim();
                if (label) parts.push({ type, value: label });
                if (label !== affix) parts.push({ type: 'literal', value: ' ' });
              }
            }
          }
          return parts;
        }
      `,
      );
    });
  },
});
