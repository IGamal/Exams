import { useMemo } from 'react';

// Pure-JS ISO-18004 Byte-mode QR Code SVG encoder (Versions 1..8, ECC Level L).
const VERSION_CAPACITY_L = [0, 17, 32, 53, 78, 106, 134, 154, 192];
const VERSION_TOTAL_CODEWORDS = [0, 26, 44, 70, 100, 134, 172, 196, 242];
const VERSION_ECC_CODEWORDS_L = [0, 7, 10, 15, 20, 26, 36, 40, 48];
const VERSION_BLOCKS_L = [
    null,
    [{ count: 1, data: 19 }],
    [{ count: 1, data: 34 }],
    [{ count: 1, data: 55 }],
    [{ count: 1, data: 80 }],
    [{ count: 1, data: 108 }],
    [{ count: 2, data: 68 }],
    [{ count: 2, data: 78 }],
    [{ count: 2, data: 97 }],
];
const ALIGNMENT_CENTERS = [
    [],
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) {
            x ^= 0x11d;
        }
    }
    for (let i = 255; i < 512; i++) {
        GF_EXP[i] = GF_EXP[i - 255];
    }
})();

function gfMul(a, b) {
    if (a === 0 || b === 0) return 0;
    return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
            next[j] ^= poly[j];
            next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
    }
    return poly;
}

function rsComputeRemainder(data, eccLen) {
    const gen = rsGeneratorPoly(eccLen);
    const buf = new Array(data.length + eccLen).fill(0);
    for (let i = 0; i < data.length; i++) {
        buf[i] = data[i];
    }
    for (let i = 0; i < data.length; i++) {
        const coef = buf[i];
        if (coef !== 0) {
            for (let j = 1; j < gen.length; j++) {
                buf[i + j] ^= gfMul(gen[j], coef);
            }
        }
    }
    return buf.slice(data.length);
}

function encodeQrMatrix(text) {
    const bytes = new TextEncoder().encode(text || 'CERT');
    let version = 1;
    while (version < 8 && bytes.length > VERSION_CAPACITY_L[version]) {
        version++;
    }
    const maxBytes = VERSION_CAPACITY_L[version];
    const payload = bytes.slice(0, maxBytes);

    const bits = [];
    const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--) {
            bits.push((val >> i) & 1);
        }
    };

    // Byte mode (0100) + 8-bit length
    pushBits(0b0100, 4);
    pushBits(payload.length, 8);
    for (const b of payload) {
        pushBits(b, 8);
    }

    const blocks = VERSION_BLOCKS_L[version];
    const totalDataCodewords = blocks.reduce((acc, blk) => acc + blk.count * blk.data, 0);
    const totalDataBits = totalDataCodewords * 8;

    const terminatorLen = Math.min(4, totalDataBits - bits.length);
    for (let i = 0; i < terminatorLen; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const padBytes = [0xec, 0x11];
    let padIdx = 0;
    while (bits.length < totalDataBits) {
        pushBits(padBytes[padIdx % 2], 8);
        padIdx++;
    }

    const dataCodewords = [];
    for (let i = 0; i < bits.length; i += 8) {
        let val = 0;
        for (let j = 0; j < 8; j++) val = (val << 1) | bits[i + j];
        dataCodewords.push(val);
    }

    const totalEcc = VERSION_ECC_CODEWORDS_L[version];
    const totalBlocks = blocks.reduce((acc, b) => acc + b.count, 0);
    const eccPerBlock = Math.floor(totalEcc / totalBlocks);

    const dataBlocks = [];
    const eccBlocks = [];
    let offset = 0;
    for (const blk of blocks) {
        for (let c = 0; c < blk.count; c++) {
            const slice = dataCodewords.slice(offset, offset + blk.data);
            offset += blk.data;
            dataBlocks.push(slice);
            eccBlocks.push(rsComputeRemainder(slice, eccPerBlock));
        }
    }

    const finalCodewords = [];
    const maxBlockLen = Math.max(...dataBlocks.map((b) => b.length));
    for (let i = 0; i < maxBlockLen; i++) {
        for (const blk of dataBlocks) {
            if (i < blk.length) finalCodewords.push(blk[i]);
        }
    }
    for (let i = 0; i < eccPerBlock; i++) {
        for (const blk of eccBlocks) {
            if (i < blk.length) finalCodewords.push(blk[i]);
        }
    }

    const size = 17 + version * 4;
    const grid = Array.from({ length: size }, () => new Array(size).fill(null));
    const reserved = Array.from({ length: size }, () => new Array(size).fill(false));

    const placeFinder = (row, col) => {
        for (let dr = -1; dr <= 7; dr++) {
            for (let dc = -1; dc <= 7; dc++) {
                const r = row + dr;
                const c = col + dc;
                if (r < 0 || r >= size || c < 0 || c >= size) continue;
                const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
                const isDark =
                    inOuter &&
                    (dr === 0 ||
                        dr === 6 ||
                        dc === 0 ||
                        dc === 6 ||
                        (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
                grid[r][c] = isDark ? 1 : 0;
                reserved[r][c] = true;
            }
        }
    };

    placeFinder(0, 0);
    placeFinder(0, size - 7);
    placeFinder(size - 7, 0);

    // Alignment patterns
    const centers = ALIGNMENT_CENTERS[version];
    for (const cr of centers) {
        for (const cc of centers) {
            if (
                (cr <= 8 && cc <= 8) ||
                (cr <= 8 && cc >= size - 9) ||
                (cr >= size - 9 && cc <= 8)
            ) {
                continue;
            }
            for (let dr = -2; dr <= 2; dr++) {
                for (let dc = -2; dc <= 2; dc++) {
                    const isDark =
                        Math.abs(dr) === 2 || Math.abs(dc) === 2 || (dr === 0 && dc === 0);
                    grid[cr + dr][cc + dc] = isDark ? 1 : 0;
                    reserved[cr + dr][cc + dc] = true;
                }
            }
        }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
        const bit = i % 2 === 0 ? 1 : 0;
        if (!reserved[6][i]) {
            grid[6][i] = bit;
            reserved[6][i] = true;
        }
        if (!reserved[i][6]) {
            grid[i][6] = bit;
            reserved[i][6] = true;
        }
    }

    // Dark module + reserve format info areas
    grid[size - 8][8] = 1;
    reserved[size - 8][8] = true;
    for (let i = 0; i < 9; i++) {
        if (i !== 6) {
            reserved[8][i] = true;
            reserved[i][8] = true;
        }
    }
    for (let i = 0; i < 8; i++) {
        reserved[8][size - 1 - i] = true;
        reserved[size - 1 - i][8] = true;
    }

    // Place data bits in zig-zag with Mask 0 ((r + c) % 2 === 0)
    const totalBits = [];
    for (const cw of finalCodewords) {
        for (let b = 7; b >= 0; b--) {
            totalBits.push((cw >> b) & 1);
        }
    }

    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col > 0; col -= 2) {
        if (col === 6) col--;
        for (let step = 0; step < size; step++) {
            const row = upward ? size - 1 - step : step;
            for (let offsetCol = 0; offsetCol < 2; offsetCol++) {
                const c = col - offsetCol;
                if (!reserved[row][c]) {
                    const bit = bitIdx < totalBits.length ? totalBits[bitIdx++] : 0;
                    const mask = (row + c) % 2 === 0 ? 1 : 0;
                    grid[row][c] = bit ^ mask;
                }
            }
        }
        upward = !upward;
    }

    // Format info for ECC Level L (01) + Mask 0 (000) -> BCH(15,5) masked with 101010000010010 = 0x77c4 (111011111000100)
    const formatBits = 0b111011111000100;
    const fBit = (i) => (formatBits >> (14 - i)) & 1;

    const coordsA = [
        [8, 0],
        [8, 1],
        [8, 2],
        [8, 3],
        [8, 4],
        [8, 5],
        [8, 7],
        [8, 8],
        [7, 8],
        [5, 8],
        [4, 8],
        [3, 8],
        [2, 8],
        [1, 8],
        [0, 8],
    ];
    const coordsB = [
        [size - 1, 8],
        [size - 2, 8],
        [size - 3, 8],
        [size - 4, 8],
        [size - 5, 8],
        [size - 6, 8],
        [size - 7, 8],
        [8, size - 8],
        [8, size - 7],
        [8, size - 6],
        [8, size - 5],
        [8, size - 4],
        [8, size - 3],
        [8, size - 2],
        [8, size - 1],
    ];

    for (let i = 0; i < 15; i++) {
        const val = fBit(i);
        grid[coordsA[i][0]][coordsA[i][1]] = val;
        grid[coordsB[i][0]][coordsB[i][1]] = val;
    }

    return { size, grid };
}

export default function QrCodeSvg({ value, size = 128, className = '' }) {
    const { size: matrixSize, grid } = useMemo(() => encodeQrMatrix(value), [value]);
    const quiet = 2;
    const viewSize = matrixSize + quiet * 2;

    return (
        <svg
            width={size}
            height={size}
            viewBox={`0 0 ${viewSize} ${viewSize}`}
            shapeRendering="crispEdges"
            role="img"
            aria-label={value}
            className={`rounded-lg bg-white p-1 border border-slate-200 ${className}`}
        >
            <rect width={viewSize} height={viewSize} fill="#ffffff" />
            {grid.map((row, r) =>
                row.map((cell, c) =>
                    cell === 1 ? (
                        <rect
                            key={`${r}-${c}`}
                            x={c + quiet}
                            y={r + quiet}
                            width={1}
                            height={1}
                            fill="#0f172a"
                        />
                    ) : null
                )
            )}
        </svg>
    );
}
