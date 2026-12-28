# BrainFuck++ Language Tutorial

> Start from scratch and write BrainFuck++ programs with memory, functions, and comments, then debug them with BF++ Studio and compile them into real Windows `.exe` files.

BrainFuck++ (abbreviated **BF++**) keeps the eight instructions of classic Brainfuck and the intuition of "moving a pointer to read and write one-dimensional memory," while adding three things that make programs genuinely readable and reusable:

- **Explicit memory declaration**: The array starts out empty; you decide how large it should be.
- **Functions**: Give a piece of code a name and call it repeatedly, as if it were a `void` function.
- **Comments**: `#`, `//`, and `/* ... */` are all supported.

This tutorial is meant to be used alongside BF++ Studio. Click **Open Full Tutorial** on the left side of the IDE to come back to it at any time; the [`examples/`](../examples/) directory contains 6 ready-to-run examples.

## 1. Your First BF++ Program

Create a new file, enter the code below, and press **F6** to run it:

```bfpp
++++++++          # Declaration: 8 '+' signs = allocate 8 memory cells
>                 # Entry: move the pointer to cell 0
++++++++++        # cell 0 = 10
[>+++++++++<-]    # Loop 10 times, adding 9 to cell 1 each time
>.                # Move the pointer to cell 1 and output 90 → uppercase letter Z
```

The terminal prints:

```text
Z
```

Line by line:

1. The `++++++++` on the first line **does not add 8 to any cell**; it declares "I want 8 cells." This is the biggest difference between BF++ and classic Brainfuck, and the next section explains it in detail.
2. The pointer starts just outside the left end of the array. After the declaration, the first real instruction must be `>`, which brings the pointer into `cell 0`.
3. `++++++++++` sets `cell 0` to 10.
4. `[>+++++++++<-]` is a loop: as long as `cell 0` is nonzero, move right to `cell 1`, add 9, then move left back to `cell 0` and subtract 1. So `cell 1` ends up as `10 × 9 = 90`.
5. `>.` moves right to `cell 1` and outputs the character with numeric value 90, namely `Z`.

> Tip: Text starting with a gray `#` in the editor is just a comment; it is not executed.

## 2. The Memory Model: Declare First, Then Enter

### 2.1 Declaring the Array Size with Leading `+` Signs

A BF++ program's memory array **starts with a size of 0**, and its size is defined by you at the beginning of the program:

```bfpp
++++++++          # Declare 8 memory cells: cell 0 ~ cell 7
>
```

The rules are:

- Starting from the top of the source (skipping whitespace and comments), the parser recognizes **a contiguous run of `+` signs** as the memory declaration.
- N `+` signs allocate N cells, numbered from `0` to `N − 1`, all initialized to `0`. Each cell is an 8-bit unsigned integer in the range `0 ~ 255`, wrapping modulo 256 when it exceeds that range.
- These leading `+` signs are used only for the declaration; they **do not** increment any cell.
- Spaces, newlines, and comments may appear between the declaration and the entry instruction. For example, `+++`, a newline, `# three cells`, a newline, and `>` is also valid.

**The meaning of `++++++++>`**: declare 8 cells and use `>` to enter `cell 0`. If you want `cell 0` to have the value 8, you need to write another group:

```bfpp
++++++++          # Declare the array size: 8
>                 # Pointer enters cell 0
++++++++          # Now this sets cell 0 to 8
```

### 2.2 The Entry Instruction Is Required

The pointer's initial position is `-1`, one cell to the left of the array. After the declaration, the first real instruction must be `>`:

```bfpp
+++               # Declaration only, no entry → error E_NO_ENTRY
```

```bfpp
+++>              # Correct: 3 cells, pointer at cell 0
```

```bfpp
+++>++++++[>++++++++++<-]>. # Correct: cell 0 is set to 6; after the loop cell 1 = 60; outputs '<'
```

With no leading `+` declaration at all, you get `E_NO_MEMORY`. If a size is declared but there are no instructions, or the first instruction is not `>` (for example, it is `[` or `.`), you get `E_NO_ENTRY`, along with a hint to add `>`.

### 2.3 Moving the Pointer and Out-of-Bounds Access

- `>`: Move the pointer one cell to the right.
- `<`: Move the pointer one cell to the left.
- There is no cell to the left of `cell 0`; executing `<` while pointing at `cell 0` gives the runtime error `E_BOUNDS`.
- There is no cell to the right of `cell N−1` either; moving right past it also gives `E_BOUNDS`.
- `+`, `-`, `.`, and `,` all require the pointer to be within the array. Using them after the declaration but before entering the array with `>` gives `E_POINTER`.

For example, the program below declares 3 cells but moves the pointer right 3 times; the third move goes out of bounds:

```bfpp
+++               # Only cell 0, 1, 2 exist
>
.                 # cell 0 = 0, outputs a NUL byte
>
>
>                 # This has moved past cell 2 → E_BOUNDS
```

When you need more space, write more leading `+` signs. BF++ Studio's memory declaration limit is **1,000,000 cells**; exceeding it gives `E_MEMORY_LIMIT`.

## 3. The Classic Eight Instructions

Apart from the leading `+` signs being used for the declaration, the remaining `+` and the other classic instructions work the same way as in Brainfuck:

| Instruction | Effect | Details in BF++ |
| --- | --- | --- |
| `+` | Add 1 to the current cell | Applies only to `+` after the declaration; adding 1 to 255 produces 0 |
| `-` | Subtract 1 from the current cell | Subtracting 1 from 0 produces 255 |
| `>` | Move the pointer right one cell | Must stay within `cell 0` to `cell N−1`; going out of bounds is an error |
| `<` | Move the pointer left one cell | Cannot move left of `cell 0`; going out of bounds is an error |
| `.` | Output the current cell as a byte | Outputs the raw byte; ASCII characters, NUL, and binary data all work |
| `,` | Read one byte into the current cell | Pauses and waits when no input is available; end of input (EOF) writes 0 to the current cell |
| `[` | Start of loop | When reached, if the current cell is 0, jump past the matching `]` |
| `]` | End of loop | When reached, if the current cell is nonzero, jump back to the first instruction after the matching `[`; if it is 0, continue downward |

### 3.1 A More Complete Loop Example

```bfpp
++++++++          # 8 cells
>
+++++             # cell 0 = 5
[>++++++++<-]     # 5 times: cell 1 += 8 each time → cell 1 = 40
>.                # Outputs the character for 40: '('
```

Changing the last line to `>+.` outputs `)` (41). To output the letter `A`, make `cell 1` equal to 65.

### 3.2 Input and EOF

`,` reads one byte from the program's input stream. When the program pauses waiting for input, BF++ Studio enables the input box at the bottom:

- Typing content into the input box and clicking "Send" feeds the text plus a newline character to the program (so after you type `abc`, the program can read `a`, `b`, `c`, and the newline in sequence).
- Clicking **EOF** marks the end of input. After that, every execution of `,` no longer waits and instead writes `0` to the current cell.
- A compiled `.exe` uses standard input and standard output directly, reading and writing byte by byte, and is not affected by the IDE input box's automatic trailing newline.

[`examples/echo.bfpp`](../examples/echo.bfpp) is an interactive echo program:

```bfpp
++++++++++++++++
>                 # cell 0
,                 # Read the first byte; waits here when no input is available
[
  .               # Output the current byte
  ,               # Read the next byte; on EOF the current cell becomes 0
]
```

Run it in the IDE, type `Hello`, and send it: the terminal echoes `Hello` followed by a newline. The program then waits for input again; click EOF to exit the loop and finish.

### 3.3 Loop Details

- Both `[` and `]` test the value of **the cell the pointer currently points to**.
- Loops can be nested; BF++ Studio supports at most **512 levels** of nesting, and deeper nesting gives `E_NESTING_LIMIT`.
- Brackets must come in pairs: a missing `]` gives `E_UNMATCHED_OPEN`; an extra `]` gives `E_UNMATCHED_CLOSE`.
- If `[` is the first character of a line and is immediately followed by `<`, it is treated first as a function definition rather than a loop. So **when the first thing inside a loop is `<`, indent the `[` on that line**, or otherwise keep it from starting in column 1. For example, `[<]` at column 1 triggers a function-related error, whereas `  [<]` indented is parsed as a loop. The `[<]` in [`examples/hello-world.bfpp`](../examples/hello-world.bfpp) is written indented.

## 4. Functions

### 4.1 Defining a Function

The format of a function definition is:

```text
[<name>
  function body
]
```

Requirements:

- The opening `[` must be **the first character of its line**, with no spaces, tabs, or anything else before it.
- It must be immediately followed by `<`, and the function name goes between `<` and `>`.
- The function body starts after `>` and continues until a matching `]`. The `]` may be on its own line or at the end of the function body; the body may be empty.
- Function definitions may appear only at the top level; they cannot be nested inside another function or a loop, otherwise you get `E_NESTED_FUNC` or a related syntax error.
- The same function name can be defined only once; otherwise you get `E_DUP_FUNC`.

A function that outputs an exclamation mark:

```bfpp
[<printBang>
+++++++++++++++++++++++++++++++++.
]
```

Those 33 `+` signs set the current cell to 33, the ASCII code for `!`, and then `.` outputs it.

### 4.2 Function Name Rules

Function names may use any printable ASCII character (33 ~ 126), except the following:

```text
< > + - [ ] , . # /
```

as well as whitespace characters. The first eight characters are already taken by BF++ instructions, `#` and `/` are used for comments, and whitespace separates instructions and function names.

It is recommended to use only letters, digits, and underscores, for example `printH`, `newline_2`, `printBang`. An empty name, a name containing illegal characters, or a header with no closing `>` is reported during parsing (`E_FUNC_NAME` / `E_FUNC_HEADER`).

### 4.3 Calling a Function

Writing a function name as a standalone word in the code calls it:

```bfpp
++++++++          # 8 cells
>                 # cell 0
printBang         # Call printBang
>                 # cell 1
printBang         # Call it again
```

Whether the function definition above is placed after or before the main program below, the program outputs:

```text
!!
```

A function call is independent of where the definition appears: the definition can come after the main program, or it can be defined first and used later. The parser collects all functions first, then binds calls to the corresponding functions.

If you call a function name that does not exist, you get `E_UNKNOWN_FUNC`, and the error message tries to suggest a similar function name. If a function is defined but never called directly or indirectly by the main program, the IDE shows a non-fatal "unused function" hint; the program can still run.

### 4.4 How Functions Work

BF++ functions have no parameter list, no return value, and no separate memory. On a call:

- A function's "initial object" is **the value at the current pointer, together with the current memory array and pointer position**. It directly reuses the caller's memory and pointer instead of getting a new copy.
- The `+ - > < , . [ ]` instructions inside the function body operate on the memory and pointer that the caller currently sees.
- After a function returns, the memory and pointer keep the state they had when the function finished; they are not restored automatically.
- Functions can call other functions, and they can call themselves (recursion). BF++ Studio allows up to about 1024 call frames, after which it reports `E_CALL_STACK`.

Therefore, to make a function output a particular character, you usually first move to a "clean" cell, or clear the current cell inside the function (`[-]`) before accumulating. The following `printBang` changes the current cell's value; before the second call, the main program uses `>` to move to another cell that is initially 0, so both outputs are `!`.

### 4.5 Recursion Example

[`examples/recursion.bfpp`](../examples/recursion.bfpp) shows how to implement recursion with shared memory when there are no explicit parameters: `cell 0` is the countdown counter, `cell 1` holds the ASCII value of `*`, and `cell 2` holds the newline.

```bfpp
++++++++++++++++
>                     # Enter cell 0: recursion counter
+++                   # cell 0 = 3
> ++++++++++++++++++++++++++++++++++++++++++     # cell 1 = 42 → *
> ++++++++++          # cell 2 = 10 → newline
<<                    # Back to cell 0
stars                 # Call the recursive function
>>.                   # Output the newline

[<stars>
  [                   # Loop as long as the current cell is nonzero
    -                 # Decrement the counter
    >.                # Move to cell 1 and output one *
    <                 # Return to the counter
    stars             # Call itself recursively
  ]
]
```

When run, it outputs `***` followed by a newline. On each recursive call to `stars`, the current cell's value and the pointer position continue to be shared; when `cell 0` reaches 0, the loop is skipped and all calls return one layer at a time.

## 5. Comments

BF++ supports three kinds of comments:

```bfpp
# Hash comment: from # to the end of the line
// Double-slash comment: from // to the end of the line
/* Block comment:
   can span multiple lines,
   and can also appear in the middle of code */
```

Rules and caveats:

- `#` and `//` comments end at the end of the line; `/* ... */` can span lines but cannot be nested.
- A `/*` with no matching `*/` gives `E_COMMENT`, pointing to where the block comment starts.
- Comments act like whitespace. They can appear inside the memory declaration (for example, splitting 8 `+` signs into several groups), between instructions, or on lines of their own.
- Comments cannot appear inside a function name or be inserted in the middle of `<name>`; `#` and `/` themselves are also forbidden in function names.
- Comments may contain Chinese and arbitrary text; outside comments, code accepts only ASCII instructions and defined function names, and any other non-ASCII character gives `E_BAD_CHAR`.
- Be careful not to write `/*` or `*/` into ordinary code; they only take effect in comment positions.

## 6. Debugging and Memory Visualization

BF++ Studio provides a complete visual debugger that puts the "invisible tape" right on the right-hand side.

### 6.1 Run, Debug, and Step

| Action | Shortcut / Button | Description |
| --- | --- | --- |
| Run | **F6** / "Run" | Execute from the beginning; the terminal shows output, waits for input, or displays errors |
| Start debugging | **F5** / "Debug" | Reset the program to the entry point and pause; you can inspect the initial memory at this point |
| Step | **F10** / "Step" | Execute the next instruction and refresh the pointer, memory, and call stack |
| Continue | **F5** in debug mode / "Continue" | Run until the next breakpoint, the end of the program, an input wait, or the step limit |
| Stop debugging | **Shift+F5** / "Stop" | End the current session and return the program to the not-running state |
| Set a breakpoint | Click an editor line number (or press **F9**) | Pause at the corresponding source line; click again to remove it |

The "per-run step limit" for continuous execution defaults to 2,000,000 instructions and can be adjusted in the "Debugger" section of the settings sidebar. When the limit is reached, the program only pauses and is not forcibly terminated: in debug mode you can click "Continue" to run another stretch or keep stepping; in normal run mode it returns to a paused state, where you can raise the limit and run again, or press F5 to enter debugging and observe the intermediate state of long-running loops.

### 6.2 Memory Inspector

The "Memory Inspector" on the right updates in real time while running and debugging:

- **Pointer scalar card**: Shows the decimal value of the cell the pointer currently points to in large digits, along with that cell's `HEX`, `BIN`, and `CHAR` representations and the current pointer index. When the pointer is outside the array, it shows `--`.
- **Memory view**: Displays each cell's index and value in a grid. Buttons at the top switch between `DEC`, `HEX`, and `ASCII` display formats; the cell under the current pointer is highlighted. With lots of memory, use the left and right page buttons to browse, or turn on "Follow pointer" to have the view follow automatically.
- **Call stack**: Shows `main`, the chain of function calls currently executing, the source line where each call occurred, and the current instruction position. During recursion you will see multiple layers of the same function name.
- **Run statistics**: Shows the number of instructions executed, the number of bytes output, the current call depth, and the total number of memory cells.

While the debugger is paused, the editor also highlights the line and marks the instruction that will execute next. For a `CALL`, the debugger enters the function body; when the last instruction in a function finishes, the call stack automatically pops and returns to the call site.

### 6.3 Terminal and Problems Panel

The bottom panel has three tabs:

- **Terminal**: Shows the program's standard output and input status. When execution reaches `,` with no input available, the input box becomes enabled; click EOF to tell the program that input has ended.
- **Problems**: Lists syntax errors and warnings in real time; clicking one jumps to the corresponding source location. Red squiggly underlines also appear in the editor.
- **Build Output**: After you click "Compile to EXE," this shows each step of the build log; on success, a build result dialog pops up with a button to open the output folder directly.

## 7. Compiling to a Windows `.exe`

In BF++ Studio, press **Ctrl+B** or click "Compile to EXE" in the top toolbar, choose a save location, and the IDE compiles the current program into a standalone Windows executable.

The compiled program:

- Is a real **Windows x64 console program**; you can double-click it or run it from `cmd` or PowerShell, and it runs independently of BF++ Studio. When launched by double-clicking in File Explorer (or starting it from the "Run" dialog), it displays `Press any key to close this window...` and waits for a keypress before exiting, so you can inspect the output; when run from an existing terminal, a pipe, or a redirection, it exits normally without blocking scripts.
- Reads the bytes needed by `,` from standard input and writes the output of `.` to standard output; output is not converted to text but written byte for byte.
- Matches the language semantics of the IDE, including memory array size, functions, and comments. Nested loops and function calls are compiled to bytecode rather than re-parsing the source at runtime.
- Uses a precompiled runtime template embedded in the IDE, so building an `.exe` does not require installing a C compiler. The build process only appends your program's bytecode payload and checksum trailer to the runtime template.
- Is small: a Hello World executable is typically only about 20 KB.

Run the generated file from the command line:

```bat
hello-world.exe
```

You can redirect input and output as usual, for example:

```bat
echo Hello | echo.exe > out.txt
```

Exit codes:

| Exit code | Meaning |
| --- | --- |
| `0` | Program executed normally to the end of the main program |
| `1` | Runtime error, such as a pointer out of bounds or call stack overflow; the error message is written to standard error |
| `2` | The program payload inside the executable is corrupted, the version does not match, or the runtime cannot read itself |

Before compiling, make sure the source passes parsing and function binding checks; if the source has syntax errors, the IDE refuses to build and lists the errors in the "Problems" and "Build Output" panels. The build process also verifies the checksum of the generated bytecode payload.

**Note**: The `BF++ Studio` installer is itself an Electron application and supports Windows 10/11 x64. The generated `.exe` also targets Windows x64 and is not guaranteed to run on 32-bit Windows or other systems. Building an `.exe` does not invoke an external compiler, and the target computer does not need any runtime libraries installed.

## 8. Complete Language Cheat Sheet

```bfpp
# 1. Declare memory: N leading + signs (must come first; only whitespace or comments may precede them)
++++++++

# 2. Enter cell 0: the first real instruction must be >
>

# 3. Main program: classic instructions and function calls
+++              # cell 0 += 3
[>++<-]          # Loop: while the current cell is nonzero
>.

# 4. Function definition: [<name> ... ] starting in column 1
[<newline>
++++++++++.
]

# 5. Call the function
newline
```

Reference table:

| Syntax | Form | Description |
| --- | --- | --- |
| Memory declaration | N consecutive `+` at the start | Allocates N cells; not a numeric operation |
| Entry | The first real instruction is `>` | The pointer enters `cell 0` from the left of the array |
| Addition / subtraction | `+` / `-` | 8-bit unsigned, modulo 256 |
| Pointer movement | `>` / `<` | Must stay within `[0, N−1]` |
| Input / output | `,` / `.` | Byte-oriented; EOF writes 0 |
| Loop | `[ ... ]` | Tests whether the current cell is 0 |
| Function definition | Starts with `[<name>` in column 1, ends with `]` | Top level only; cannot be nested |
| Function call | Write the function name in code | Shares memory and pointer; supports recursion |
| Comments | `# ...`, `// ...`, `/* ... */` | Block comments cannot be nested |

## 9. Common Errors and Troubleshooting

| Error code | Typical cause | How to fix it |
| --- | --- | --- |
| `E_NO_MEMORY` | No `+` declaration at the start of the source | Write N `+` signs at the very beginning of the program, e.g. `++++++++` means 8 cells |
| `E_NO_ENTRY` | Declaration with no instructions, or the first instruction is not `>` | Put `>` right after the declaration to enter `cell 0` |
| `E_MEMORY_LIMIT` | More than 1,000,000 cells declared | Declare fewer cells; estimate how much space the algorithm needs first |
| `E_FUNC_HEADER` | `[<name` is missing `>` or `<` is not on the same line | Write the complete `[<name>`, with only the header on that line |
| `E_FUNC_NAME` | Function name is empty or contains forbidden characters | Use letters, digits, and underscores; do not use instruction characters, `#`, `/`, or whitespace |
| `E_FUNC_UNCLOSED` | Function body is missing its closing `]`, or `[` is not in column 1 | Write `[<name>` in column 1 and add the matching `]` |
| `E_NESTED_FUNC` | A nested `[<` in column 1 appears inside a function | Function definitions may only be one level deep; indent loops inside function bodies |
| `E_DUP_FUNC` | The same function name is defined twice | Remove the duplicate definition or rename it |
| `E_UNKNOWN_FUNC` | Calling an undefined function name, or a typo | Check the spelling and make sure the function definition's `[` is at the start of a line |
| `E_UNMATCHED_OPEN` | A `[` with no `]` | Add the closing bracket for the loop or function body |
| `E_UNMATCHED_CLOSE` | A `]` with no matching `[` | Remove the extra `]` or add the missing opening bracket |
| `E_NESTING_LIMIT` | Loop nesting exceeds 512 levels | Reduce nesting or rewrite the algorithm |
| `E_COMMENT` | A `/*` block comment has no `*/` | Add `*/` where the comment ends |
| `E_BAD_CHAR` | A non-ASCII character outside a comment, or an invalid symbol | Check for Chinese punctuation, full-width spaces, etc.; outside comments and whitespace, use only valid ASCII instructions and function names |
| `E_BOUNDS` | Pointer moved right past `cell N−1`, or left from `cell 0` | Increase the declared size, or check that the pointer returns to the right place in loops |
| `E_POINTER` | A cell is read or written before entering the array with `>` | Execute `>` right after the declaration |
| `E_CALL_STACK` | Recursion is too deep or the recursion's termination condition was forgotten | Check the recursion condition, or reduce the recursion depth |
| `E_OUTPUT_LIMIT` | Output exceeds 8 MiB (IDE limit) | Produce less output, or run the compiled `.exe` directly |
| (step limit, not an error code) | Steps in one continuous run reach the limit (IDE protection) | Check for an infinite loop; in debug mode you can click "Continue", or raise the step limit in settings |

Runtime errors display the error code in the terminal, the offending source line and column (in the IDE), the function name at the time, and the step count; the status bar and Problems panel also show a hint in Chinese.

## 10. Boundaries and Design Conventions

- **The array size is fixed**: Once the declaration takes effect, the array cannot grow or shrink dynamically. If you need more cells, declare a larger size at the beginning of the source.
- **No negative indices**: Nothing to the left of `cell 0` is accessible; if you need a "temporary leftmost cell," reserve one yourself and make sure loops return to a legal position when they finish.
- **Values are 8-bit unsigned bytes**: Do not expect integer overflow errors; 256 wraps to 0, and −1 becomes 255.
- **Functions have no parameters or return values**: Parameters and results are passed through shared memory and the current pointer position; functions do not create local variables and do not save or restore the pointer.
- **Function names cannot overlap with instructions**: Function names may not contain `+ - < > [ ] , . # /`. When calling a function, the boundary between the function name and adjacent instructions must be clear; for example, with `printBang.`, will the parser first recognize the function name `printBang.`? No—`.` is a reserved character, so it ends the function name and acts as the output instruction. Alphanumeric characters immediately following `printBang` become part of the name, so it is best to separate calls with spaces or newlines.
- **Non-ASCII characters in source are allowed only in comments**; string constants are not a BF++ language feature. To output characters, use ASCII codes and `+` arithmetic.
- **Block comments cannot be nested**: `/* a /* b */` ends at the first `*/`.
- **Memory must be declared at the very front**: Writing an isolated group of `+` signs after the program has started does not change the array size; those `+` signs are executed only as ordinary arithmetic instructions.

## 11. Example Files

The [`examples/`](../examples/) directory contains the following examples, which you can open and run directly in the IDE or load with one click from the "Examples" panel on the left:

| File | Topic | Output / Behavior |
| --- | --- | --- |
| [`hello-world.bfpp`](../examples/hello-world.bfpp) | Nested loops (16 cells) | `Hello World!` and a newline |
| [`character.bfpp`](../examples/character.bfpp) | Multiplication and addition to produce an ASCII character | `A` and a newline |
| [`alphabet.bfpp`](../examples/alphabet.bfpp) | 26 iterations | Uppercase alphabet from `A` to `Z` and a newline |
| [`echo.bfpp`](../examples/echo.bfpp) | Interactive input/output | Echoes input; finishes after EOF is sent |
| [`functions.bfpp`](../examples/functions.bfpp) | Multiple functions and a shared pointer | `Hi!` and a newline |
| [`recursion.bfpp`](../examples/recursion.bfpp) | Function recursion | `***` and a newline |

Suggested reading order: first run `hello-world.bfpp` and step through it with F10 to watch the pointer and memory change on the right; then open `functions.bfpp` to watch the call stack enter and leave functions; finally, try changing the initial counter in `recursion.bfpp` and see how the output changes.

## 12. Going Further

- To learn how the project is built, how the installer is packaged, or how to run and compile from the command line, read [`README.md`](../README.md) in the project root.
- To inspect the implementations of the language core, compiler, and runtime, read [`src/core/bfpp-core.js`](../src/core/bfpp-core.js), [`src/core/native-compiler.js`](../src/core/native-compiler.js), and [`runtime/bfpp-runtime.c`](../runtime/bfpp-runtime.c).
- To add your own example, create a new `.bfpp` file and register its title, description, and icon name in [`examples/manifest.json`](../examples/manifest.json); the IDE's Examples panel reads the manifest automatically.

Now open BF++ Studio, write your first `++++++++>`, and set the pointer in motion.
