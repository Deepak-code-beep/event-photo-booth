interface KeypadProps {
  onKey: (character: string) => void;
  onBackspace: () => void;
  onClear?: () => void;
  extraKeys?: string[];
}

const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

/** Big numeric keypad for phone numbers and the admin PIN. */
export function NumericKeypad({ onKey, onBackspace, onClear, extraKeys = [] }: KeypadProps) {
  return (
    <div className="keypad" role="group" aria-label="Number pad">
      {DIGITS.map((digit) => (
        <button key={digit} type="button" className="keypad__key" onClick={() => onKey(digit)}>
          {digit}
        </button>
      ))}
      {extraKeys[0] ? (
        <button type="button" className="keypad__key" onClick={() => onKey(extraKeys[0])}>
          {extraKeys[0]}
        </button>
      ) : (
        <button type="button" className="keypad__key keypad__key--muted" onClick={onClear} disabled={!onClear}>
          Clear
        </button>
      )}
      <button type="button" className="keypad__key" onClick={() => onKey('0')}>
        0
      </button>
      <button type="button" className="keypad__key keypad__key--muted" onClick={onBackspace}>
        ⌫
      </button>
    </div>
  );
}

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'];
const SYMBOLS = ['@', '.', '_', '-', '+', 'gmail.com', 'outlook.com', 'yahoo.com'];

interface KeyboardProps {
  onKey: (character: string) => void;
  onBackspace: () => void;
  onClear: () => void;
}

/** Compact touch keyboard so guests never need a physical keyboard. */
export function TextKeyboard({ onKey, onBackspace, onClear }: KeyboardProps) {
  return (
    <div className="keyboard" role="group" aria-label="Keyboard">
      {ROWS.map((row) => (
        <div key={row} className="keyboard__row">
          {row.split('').map((character) => (
            <button
              key={character}
              type="button"
              className="keyboard__key"
              onClick={() => onKey(character)}
            >
              {character}
            </button>
          ))}
        </div>
      ))}
      <div className="keyboard__row">
        {'0123456789'.split('').map((digit) => (
          <button key={digit} type="button" className="keyboard__key" onClick={() => onKey(digit)}>
            {digit}
          </button>
        ))}
      </div>
      <div className="keyboard__row keyboard__row--wide">
        {SYMBOLS.map((symbol) => (
          <button
            key={symbol}
            type="button"
            className="keyboard__key keyboard__key--wide"
            onClick={() => onKey(symbol)}
          >
            {symbol}
          </button>
        ))}
        <button type="button" className="keyboard__key keyboard__key--wide" onClick={onBackspace}>
          ⌫
        </button>
        <button type="button" className="keyboard__key keyboard__key--wide" onClick={onClear}>
          Clear
        </button>
      </div>
    </div>
  );
}
