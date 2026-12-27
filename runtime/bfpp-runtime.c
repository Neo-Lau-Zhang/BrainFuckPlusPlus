/*
 * BF++ native runtime stub
 * ---------------------------------------------------------------------------
 * This small, self-contained Windows console executable is the template for
 * every .exe produced by BF++ Studio. The studio appends a compiled BF++
 * bytecode payload plus a 32-byte footer, then the stub:
 *   1. opens its own executable and verifies the footer,
 *   2. loads and validates the payload,
 *   3. executes the bytecode on a strictly bounds-checked 8-bit tape.
 *
 * No compiler, DLL, or runtime needs to be installed on the end user's PC.
 * Build: see scripts/build-runtime.js  (MinGW-w64 x86_64, static, stripped)
 */
#define _CRT_SECURE_NO_WARNINGS
#include <windows.h>
#include <stdio.h>
#include <stdlib.h>
#include <stdint.h>
#include <string.h>
#include <io.h>
#include <fcntl.h>
#include <conio.h>

#define FOOTER_SIZE 32
#define CALL_STACK_LIMIT 1024
#define MAX_MEMORY_CELLS 100000000u

/* Opcodes — kept in sync with src/core/native-compiler.js */
enum {
    I_ADD  = 1, /* u8  immediate (mod 256) */
    I_MOVE = 2, /* i32 signed delta */
    I_OUT  = 3,
    I_IN   = 4,
    I_JZ   = 5, /* u32 target (jump if current cell == 0) */
    I_JNZ  = 6, /* u32 target (jump if current cell != 0) */
    I_CALL = 7, /* u32 function id */
    I_RET  = 8,
    I_HALT = 9
};

static uint32_t rd32(const unsigned char *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) |
           ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

static int32_t rdi32(const unsigned char *p) {
    return (int32_t)rd32(p);
}

static uint32_t fnv1a(const unsigned char *data, size_t size) {
    uint32_t h = 2166136261u;
    for (size_t i = 0; i < size; i++) {
        h ^= data[i];
        h *= 16777619u;
    }
    return h;
}

/*
 * Keep the console readable after a program runs.
 *
 * Explorer (or the Run dialog) gives a console program a brand-new console
 * that contains only this process. When main() returns, Windows closes that
 * console immediately, so a fast program such as Hello World flashes by and
 * the user never sees its output. Existing shells, Windows Terminal tabs and
 * our stdin/stdout pipes all have either another process on the console or no
 * console at all; those must keep exiting normally for scripts and tests.
 *
 * A redirected or piped run can still be the only process on a hidden
 * console, so also require stdin and stdout to be real console handles.
 * GetConsoleProcessList returns the number of processes attached to our
 * console (or the required buffer size when 2 slots are not enough). Only
 * the standalone-console case (count == 1, both handles are consoles) pauses.
 */
static int should_hold_console(void) {
    DWORD processes[2];
    DWORD mode;
    HANDLE input = GetStdHandle(STD_INPUT_HANDLE);
    HANDLE output = GetStdHandle(STD_OUTPUT_HANDLE);
    if (GetConsoleProcessList(processes, 2) != 1) return 0;
    if (!GetConsoleMode(input, &mode)) return 0;
    if (!GetConsoleMode(output, &mode)) return 0;
    return 1;
}

static int finish_process(int exit_code) {
    fflush(stdout);
    fflush(stderr);
    if (should_hold_console()) {
        fputs("\nPress any key to close this window...", stdout);
        fflush(stdout);
        _getch();
    }
    return exit_code;
}

static const unsigned char *read_own_payload(size_t *out_size) {
    static const char FOOTER_MAGIC[8] = { 'B', 'F', 'P', 'P', 'E', 'N', 'D', '!' };
    static const char PAYLOAD_MAGIC[4] = { 'B', 'F', 'P', '1' };
    wchar_t path[32768];
    DWORD n = GetModuleFileNameW(NULL, path, (DWORD)(sizeof(path) / sizeof(path[0])));
    if (n == 0 || n >= (DWORD)(sizeof(path) / sizeof(path[0]))) {
        fprintf(stderr, "[BF++ runtime error] Cannot locate the executable file.\n");
        return NULL;
    }

    FILE *f = _wfopen(path, L"rb");
    if (!f) {
        fprintf(stderr, "[BF++ runtime error] Cannot open the executable file.\n");
        return NULL;
    }
    if (_fseeki64(f, 0, SEEK_END) != 0) {
        fclose(f);
        return NULL;
    }
    __int64 file_size = _ftelli64(f);
    if (file_size < 64) {
        fprintf(stderr, "[BF++ runtime error] This file does not contain a BF++ program.\n");
        fclose(f);
        return NULL;
    }
    if (_fseeki64(f, file_size - FOOTER_SIZE, SEEK_SET) != 0) {
        fclose(f);
        return NULL;
    }
    unsigned char footer[FOOTER_SIZE];
    if (fread(footer, 1, FOOTER_SIZE, f) != FOOTER_SIZE) {
        fclose(f);
        return NULL;
    }
    if (memcmp(footer, FOOTER_MAGIC, 8) != 0) {
        fprintf(stderr, "[BF++ runtime error] This file is not a compiled BF++ executable.\n");
        fclose(f);
        return NULL;
    }
    uint32_t version = rd32(footer + 8);
    uint32_t payload_offset = rd32(footer + 12);
    uint32_t payload_size = rd32(footer + 16);
    uint32_t checksum = rd32(footer + 20);
    if (version != 1) {
        fprintf(stderr, "[BF++ runtime error] Unsupported program format (version %u).\n", version);
        fclose(f);
        return NULL;
    }
    if (payload_size < 28 ||
        (__int64)payload_offset + (__int64)payload_size + FOOTER_SIZE > file_size) {
        fprintf(stderr, "[BF++ runtime error] Corrupt program footer.\n");
        fclose(f);
        return NULL;
    }
    unsigned char *payload = (unsigned char *)malloc(payload_size);
    if (!payload) {
        fprintf(stderr, "[BF++ runtime error] Out of memory while loading the program.\n");
        fclose(f);
        return NULL;
    }
    if (_fseeki64(f, (__int64)payload_offset, SEEK_SET) != 0 ||
        fread(payload, 1, payload_size, f) != payload_size) {
        fprintf(stderr, "[BF++ runtime error] Cannot read the embedded program.\n");
        free(payload);
        fclose(f);
        return NULL;
    }
    fclose(f);

    if (memcmp(payload, PAYLOAD_MAGIC, 4) != 0 || fnv1a(payload, payload_size) != checksum) {
        fprintf(stderr, "[BF++ runtime error] Embedded program failed its integrity check. Rebuild the executable.\n");
        free(payload);
        return NULL;
    }
    *out_size = payload_size;
    return payload;
}

int main(void) {
    /* Keep data exact: no CR/LF translation for stdin/stdout. */
    _setmode(_fileno(stdin), _O_BINARY);
    _setmode(_fileno(stdout), _O_BINARY);

    size_t payload_size = 0;
    unsigned char *payload = (unsigned char *)read_own_payload(&payload_size);
    if (!payload) return finish_process(2);

    if (payload_size < 28) {
        fprintf(stderr, "[BF++ runtime error] Program payload is too small.\n");
        free(payload);
        return finish_process(2);
    }

    uint32_t version = rd32(payload + 4);
    uint32_t memory_size = rd32(payload + 8);
    uint32_t fn_count = rd32(payload + 12);
    uint32_t entry_id = rd32(payload + 16);
    uint32_t code_len = rd32(payload + 20);

    if (version != 1 || memory_size == 0 || memory_size > MAX_MEMORY_CELLS ||
        fn_count == 0 || fn_count > 1000000u || entry_id >= fn_count) {
        fprintf(stderr, "[BF++ runtime error] Invalid program header.\n");
        free(payload);
        return finish_process(2);
    }
    uint64_t header_size64 = 24ull + 4ull * (uint64_t)fn_count;
    if (header_size64 > payload_size || header_size64 > 0xFFFFFFFFull) {
        fprintf(stderr, "[BF++ runtime error] Invalid function table.\n");
        free(payload);
        return finish_process(2);
    }
    size_t header_size = (size_t)header_size64;
    if ((uint64_t)header_size + (uint64_t)code_len != (uint64_t)payload_size) {
        fprintf(stderr, "[BF++ runtime error] Program code is truncated or has trailing data.\n");
        free(payload);
        return finish_process(2);
    }
    const unsigned char *code = payload + header_size;
    const unsigned char *table = payload + 24;
    for (uint32_t i = 0; i < fn_count; i++) {
        if (rd32(table + 4u * i) >= code_len) {
            fprintf(stderr, "[BF++ runtime error] Function %u lies outside the program.\n", i);
            free(payload);
            return finish_process(2);
        }
    }

    unsigned char *memory = (unsigned char *)calloc(memory_size, 1);
    if (!memory) {
        fprintf(stderr, "[BF++ runtime error] Out of memory (%u cells requested).\n", memory_size);
        free(payload);
        return finish_process(2);
    }

    uint32_t call_stack[CALL_STACK_LIMIT];
    uint32_t depth = 0;
    uint32_t ip = rd32(table + 4u * entry_id);
    int64_t ptr = -1;                 /* just before cell 0; first > enters */
    uint64_t steps = 0;
    int exit_code = 0;

#define FAIL(msg) do { \
        fprintf(stderr, "\n[BF++ runtime error] %s (pc=%u, step=%llu)\n", (msg), (unsigned)ip, (unsigned long long)steps); \
        exit_code = 1; goto cleanup; \
    } while (0)
#define REQUIRE_OPERAND(n) do { \
        if ((uint64_t)ip + (n) > (uint64_t)code_len) FAIL("Truncated instruction in program."); \
    } while (0)
#define REQUIRE_CELL() do { \
        if (ptr < 0 || (uint64_t)ptr >= (uint64_t)memory_size) FAIL("The memory pointer is outside the array."); \
    } while (0)

    for (;;) {
        if (ip >= code_len) FAIL("Instruction pointer left the program.");
        unsigned char op = code[ip];
        switch (op) {
            case I_ADD: {
                REQUIRE_OPERAND(2);
                REQUIRE_CELL();
                memory[ptr] = (unsigned char)(memory[ptr] + code[ip + 1]);
                ip += 2;
                steps++;
                break;
            }
            case I_MOVE: {
                REQUIRE_OPERAND(5);
                int64_t np = ptr + (int64_t)rdi32(code + ip + 1);
                if (np < 0 || (uint64_t)np >= (uint64_t)memory_size) {
                    FAIL("The memory pointer moved outside the array.");
                }
                ptr = np;
                ip += 5;
                steps++;
                break;
            }
            case I_OUT: {
                REQUIRE_CELL();
                putchar(memory[ptr]);
                ip += 1;
                steps++;
                break;
            }
            case I_IN: {
                REQUIRE_CELL();
                int c = getchar();
                memory[ptr] = (c == EOF) ? 0 : (unsigned char)c;
                ip += 1;
                steps++;
                break;
            }
            case I_JZ: {
                REQUIRE_OPERAND(5);
                REQUIRE_CELL();
                uint32_t target = rd32(code + ip + 1);
                if (target >= code_len) FAIL("Loop target is outside the program.");
                ip = (memory[ptr] == 0) ? target : (uint32_t)(ip + 5);
                steps++;
                break;
            }
            case I_JNZ: {
                REQUIRE_OPERAND(5);
                REQUIRE_CELL();
                uint32_t target = rd32(code + ip + 1);
                if (target >= code_len) FAIL("Loop target is outside the program.");
                ip = (memory[ptr] != 0) ? target : (uint32_t)(ip + 5);
                steps++;
                break;
            }
            case I_CALL: {
                REQUIRE_OPERAND(5);
                uint32_t fn = rd32(code + ip + 1);
                if (fn >= fn_count) FAIL("Call to an unknown function.");
                if (depth >= CALL_STACK_LIMIT) FAIL("Call stack overflow (limit 1024).");
                call_stack[depth++] = (uint32_t)(ip + 5);
                ip = rd32(table + 4u * fn);
                steps++;
                break;
            }
            case I_RET: {
                if (depth == 0) FAIL("Return outside a function call.");
                ip = call_stack[--depth];
                steps++;
                break;
            }
            case I_HALT: {
                fflush(stdout);
                goto cleanup;
            }
            default:
                FAIL("Unknown instruction in program image.");
        }
    }

cleanup:
    free(memory);
    free(payload);
    return finish_process(exit_code);
#undef FAIL
#undef REQUIRE_OPERAND
#undef REQUIRE_CELL
}
