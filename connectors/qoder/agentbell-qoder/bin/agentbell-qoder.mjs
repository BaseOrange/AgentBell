#!/usr/bin/env node
import { createRequire as __abCreateRequire } from "node:module"; const require = __abCreateRequire(import.meta.url);
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});
var __commonJS = (cb, mod) => function __require2() {
  try {
    return mod || (0, cb[__getOwnPropNames(cb)[0]])((mod = { exports: {} }).exports, mod), mod.exports;
  } catch (e) {
    throw mod = 0, e;
  }
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMode.js
var require_QRMode = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMode.js"(exports, module) {
    module.exports = {
      MODE_NUMBER: 1 << 0,
      MODE_ALPHA_NUM: 1 << 1,
      MODE_8BIT_BYTE: 1 << 2,
      MODE_KANJI: 1 << 3
    };
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QR8bitByte.js
var require_QR8bitByte = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QR8bitByte.js"(exports, module) {
    var QRMode2 = require_QRMode();
    function QR8bitByte(data) {
      this.mode = QRMode2.MODE_8BIT_BYTE;
      this.data = data;
    }
    QR8bitByte.prototype = {
      getLength: function() {
        return this.data.length;
      },
      write: function(buffer) {
        for (var i = 0; i < this.data.length; i++) {
          buffer.put(this.data.charCodeAt(i), 8);
        }
      }
    };
    module.exports = QR8bitByte;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMath.js
var require_QRMath = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMath.js"(exports, module) {
    var QRMath2 = {
      glog: function(n) {
        if (n < 1) {
          throw new Error("glog(" + n + ")");
        }
        return QRMath2.LOG_TABLE[n];
      },
      gexp: function(n) {
        while (n < 0) {
          n += 255;
        }
        while (n >= 256) {
          n -= 255;
        }
        return QRMath2.EXP_TABLE[n];
      },
      EXP_TABLE: new Array(256),
      LOG_TABLE: new Array(256)
    };
    for (i = 0; i < 8; i++) {
      QRMath2.EXP_TABLE[i] = 1 << i;
    }
    var i;
    for (i = 8; i < 256; i++) {
      QRMath2.EXP_TABLE[i] = QRMath2.EXP_TABLE[i - 4] ^ QRMath2.EXP_TABLE[i - 5] ^ QRMath2.EXP_TABLE[i - 6] ^ QRMath2.EXP_TABLE[i - 8];
    }
    var i;
    for (i = 0; i < 255; i++) {
      QRMath2.LOG_TABLE[QRMath2.EXP_TABLE[i]] = i;
    }
    var i;
    module.exports = QRMath2;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRPolynomial.js
var require_QRPolynomial = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRPolynomial.js"(exports, module) {
    var QRMath2 = require_QRMath();
    function QRPolynomial(num, shift) {
      if (num.length === void 0) {
        throw new Error(num.length + "/" + shift);
      }
      var offset = 0;
      while (offset < num.length && num[offset] === 0) {
        offset++;
      }
      this.num = new Array(num.length - offset + shift);
      for (var i = 0; i < num.length - offset; i++) {
        this.num[i] = num[i + offset];
      }
    }
    QRPolynomial.prototype = {
      get: function(index) {
        return this.num[index];
      },
      getLength: function() {
        return this.num.length;
      },
      multiply: function(e) {
        var num = new Array(this.getLength() + e.getLength() - 1);
        for (var i = 0; i < this.getLength(); i++) {
          for (var j = 0; j < e.getLength(); j++) {
            num[i + j] ^= QRMath2.gexp(QRMath2.glog(this.get(i)) + QRMath2.glog(e.get(j)));
          }
        }
        return new QRPolynomial(num, 0);
      },
      mod: function(e) {
        if (this.getLength() - e.getLength() < 0) {
          return this;
        }
        var ratio = QRMath2.glog(this.get(0)) - QRMath2.glog(e.get(0));
        var num = new Array(this.getLength());
        for (var i = 0; i < this.getLength(); i++) {
          num[i] = this.get(i);
        }
        for (var x = 0; x < e.getLength(); x++) {
          num[x] ^= QRMath2.gexp(QRMath2.glog(e.get(x)) + ratio);
        }
        return new QRPolynomial(num, 0).mod(e);
      }
    };
    module.exports = QRPolynomial;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMaskPattern.js
var require_QRMaskPattern = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRMaskPattern.js"(exports, module) {
    module.exports = {
      PATTERN000: 0,
      PATTERN001: 1,
      PATTERN010: 2,
      PATTERN011: 3,
      PATTERN100: 4,
      PATTERN101: 5,
      PATTERN110: 6,
      PATTERN111: 7
    };
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRUtil.js
var require_QRUtil = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRUtil.js"(exports, module) {
    var QRMode2 = require_QRMode();
    var QRPolynomial = require_QRPolynomial();
    var QRMath2 = require_QRMath();
    var QRMaskPattern2 = require_QRMaskPattern();
    var QRUtil2 = {
      PATTERN_POSITION_TABLE: [
        [],
        [6, 18],
        [6, 22],
        [6, 26],
        [6, 30],
        [6, 34],
        [6, 22, 38],
        [6, 24, 42],
        [6, 26, 46],
        [6, 28, 50],
        [6, 30, 54],
        [6, 32, 58],
        [6, 34, 62],
        [6, 26, 46, 66],
        [6, 26, 48, 70],
        [6, 26, 50, 74],
        [6, 30, 54, 78],
        [6, 30, 56, 82],
        [6, 30, 58, 86],
        [6, 34, 62, 90],
        [6, 28, 50, 72, 94],
        [6, 26, 50, 74, 98],
        [6, 30, 54, 78, 102],
        [6, 28, 54, 80, 106],
        [6, 32, 58, 84, 110],
        [6, 30, 58, 86, 114],
        [6, 34, 62, 90, 118],
        [6, 26, 50, 74, 98, 122],
        [6, 30, 54, 78, 102, 126],
        [6, 26, 52, 78, 104, 130],
        [6, 30, 56, 82, 108, 134],
        [6, 34, 60, 86, 112, 138],
        [6, 30, 58, 86, 114, 142],
        [6, 34, 62, 90, 118, 146],
        [6, 30, 54, 78, 102, 126, 150],
        [6, 24, 50, 76, 102, 128, 154],
        [6, 28, 54, 80, 106, 132, 158],
        [6, 32, 58, 84, 110, 136, 162],
        [6, 26, 54, 82, 110, 138, 166],
        [6, 30, 58, 86, 114, 142, 170]
      ],
      G15: 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0,
      G18: 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0,
      G15_MASK: 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1,
      getBCHTypeInfo: function(data) {
        var d = data << 10;
        while (QRUtil2.getBCHDigit(d) - QRUtil2.getBCHDigit(QRUtil2.G15) >= 0) {
          d ^= QRUtil2.G15 << QRUtil2.getBCHDigit(d) - QRUtil2.getBCHDigit(QRUtil2.G15);
        }
        return (data << 10 | d) ^ QRUtil2.G15_MASK;
      },
      getBCHTypeNumber: function(data) {
        var d = data << 12;
        while (QRUtil2.getBCHDigit(d) - QRUtil2.getBCHDigit(QRUtil2.G18) >= 0) {
          d ^= QRUtil2.G18 << QRUtil2.getBCHDigit(d) - QRUtil2.getBCHDigit(QRUtil2.G18);
        }
        return data << 12 | d;
      },
      getBCHDigit: function(data) {
        var digit = 0;
        while (data !== 0) {
          digit++;
          data >>>= 1;
        }
        return digit;
      },
      getPatternPosition: function(typeNumber) {
        return QRUtil2.PATTERN_POSITION_TABLE[typeNumber - 1];
      },
      getMask: function(maskPattern, i, j) {
        switch (maskPattern) {
          case QRMaskPattern2.PATTERN000:
            return (i + j) % 2 === 0;
          case QRMaskPattern2.PATTERN001:
            return i % 2 === 0;
          case QRMaskPattern2.PATTERN010:
            return j % 3 === 0;
          case QRMaskPattern2.PATTERN011:
            return (i + j) % 3 === 0;
          case QRMaskPattern2.PATTERN100:
            return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 === 0;
          case QRMaskPattern2.PATTERN101:
            return i * j % 2 + i * j % 3 === 0;
          case QRMaskPattern2.PATTERN110:
            return (i * j % 2 + i * j % 3) % 2 === 0;
          case QRMaskPattern2.PATTERN111:
            return (i * j % 3 + (i + j) % 2) % 2 === 0;
          default:
            throw new Error("bad maskPattern:" + maskPattern);
        }
      },
      getErrorCorrectPolynomial: function(errorCorrectLength) {
        var a = new QRPolynomial([1], 0);
        for (var i = 0; i < errorCorrectLength; i++) {
          a = a.multiply(new QRPolynomial([1, QRMath2.gexp(i)], 0));
        }
        return a;
      },
      getLengthInBits: function(mode, type) {
        if (1 <= type && type < 10) {
          switch (mode) {
            case QRMode2.MODE_NUMBER:
              return 10;
            case QRMode2.MODE_ALPHA_NUM:
              return 9;
            case QRMode2.MODE_8BIT_BYTE:
              return 8;
            case QRMode2.MODE_KANJI:
              return 8;
            default:
              throw new Error("mode:" + mode);
          }
        } else if (type < 27) {
          switch (mode) {
            case QRMode2.MODE_NUMBER:
              return 12;
            case QRMode2.MODE_ALPHA_NUM:
              return 11;
            case QRMode2.MODE_8BIT_BYTE:
              return 16;
            case QRMode2.MODE_KANJI:
              return 10;
            default:
              throw new Error("mode:" + mode);
          }
        } else if (type < 41) {
          switch (mode) {
            case QRMode2.MODE_NUMBER:
              return 14;
            case QRMode2.MODE_ALPHA_NUM:
              return 13;
            case QRMode2.MODE_8BIT_BYTE:
              return 16;
            case QRMode2.MODE_KANJI:
              return 12;
            default:
              throw new Error("mode:" + mode);
          }
        } else {
          throw new Error("type:" + type);
        }
      },
      getLostPoint: function(qrCode) {
        var moduleCount = qrCode.getModuleCount();
        var lostPoint = 0;
        var row = 0;
        var col = 0;
        for (row = 0; row < moduleCount; row++) {
          for (col = 0; col < moduleCount; col++) {
            var sameCount = 0;
            var dark = qrCode.isDark(row, col);
            for (var r = -1; r <= 1; r++) {
              if (row + r < 0 || moduleCount <= row + r) {
                continue;
              }
              for (var c = -1; c <= 1; c++) {
                if (col + c < 0 || moduleCount <= col + c) {
                  continue;
                }
                if (r === 0 && c === 0) {
                  continue;
                }
                if (dark === qrCode.isDark(row + r, col + c)) {
                  sameCount++;
                }
              }
            }
            if (sameCount > 5) {
              lostPoint += 3 + sameCount - 5;
            }
          }
        }
        for (row = 0; row < moduleCount - 1; row++) {
          for (col = 0; col < moduleCount - 1; col++) {
            var count = 0;
            if (qrCode.isDark(row, col)) count++;
            if (qrCode.isDark(row + 1, col)) count++;
            if (qrCode.isDark(row, col + 1)) count++;
            if (qrCode.isDark(row + 1, col + 1)) count++;
            if (count === 0 || count === 4) {
              lostPoint += 3;
            }
          }
        }
        for (row = 0; row < moduleCount; row++) {
          for (col = 0; col < moduleCount - 6; col++) {
            if (qrCode.isDark(row, col) && !qrCode.isDark(row, col + 1) && qrCode.isDark(row, col + 2) && qrCode.isDark(row, col + 3) && qrCode.isDark(row, col + 4) && !qrCode.isDark(row, col + 5) && qrCode.isDark(row, col + 6)) {
              lostPoint += 40;
            }
          }
        }
        for (col = 0; col < moduleCount; col++) {
          for (row = 0; row < moduleCount - 6; row++) {
            if (qrCode.isDark(row, col) && !qrCode.isDark(row + 1, col) && qrCode.isDark(row + 2, col) && qrCode.isDark(row + 3, col) && qrCode.isDark(row + 4, col) && !qrCode.isDark(row + 5, col) && qrCode.isDark(row + 6, col)) {
              lostPoint += 40;
            }
          }
        }
        var darkCount = 0;
        for (col = 0; col < moduleCount; col++) {
          for (row = 0; row < moduleCount; row++) {
            if (qrCode.isDark(row, col)) {
              darkCount++;
            }
          }
        }
        var ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
        lostPoint += ratio * 10;
        return lostPoint;
      }
    };
    module.exports = QRUtil2;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js
var require_QRErrorCorrectLevel = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRErrorCorrectLevel.js"(exports, module) {
    module.exports = {
      L: 1,
      M: 0,
      Q: 3,
      H: 2
    };
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRRSBlock.js
var require_QRRSBlock = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRRSBlock.js"(exports, module) {
    var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
    function QRRSBlock2(totalCount, dataCount) {
      this.totalCount = totalCount;
      this.dataCount = dataCount;
    }
    QRRSBlock2.RS_BLOCK_TABLE = [
      // L
      // M
      // Q
      // H
      // 1
      [1, 26, 19],
      [1, 26, 16],
      [1, 26, 13],
      [1, 26, 9],
      // 2
      [1, 44, 34],
      [1, 44, 28],
      [1, 44, 22],
      [1, 44, 16],
      // 3
      [1, 70, 55],
      [1, 70, 44],
      [2, 35, 17],
      [2, 35, 13],
      // 4		
      [1, 100, 80],
      [2, 50, 32],
      [2, 50, 24],
      [4, 25, 9],
      // 5
      [1, 134, 108],
      [2, 67, 43],
      [2, 33, 15, 2, 34, 16],
      [2, 33, 11, 2, 34, 12],
      // 6
      [2, 86, 68],
      [4, 43, 27],
      [4, 43, 19],
      [4, 43, 15],
      // 7		
      [2, 98, 78],
      [4, 49, 31],
      [2, 32, 14, 4, 33, 15],
      [4, 39, 13, 1, 40, 14],
      // 8
      [2, 121, 97],
      [2, 60, 38, 2, 61, 39],
      [4, 40, 18, 2, 41, 19],
      [4, 40, 14, 2, 41, 15],
      // 9
      [2, 146, 116],
      [3, 58, 36, 2, 59, 37],
      [4, 36, 16, 4, 37, 17],
      [4, 36, 12, 4, 37, 13],
      // 10		
      [2, 86, 68, 2, 87, 69],
      [4, 69, 43, 1, 70, 44],
      [6, 43, 19, 2, 44, 20],
      [6, 43, 15, 2, 44, 16],
      // 11
      [4, 101, 81],
      [1, 80, 50, 4, 81, 51],
      [4, 50, 22, 4, 51, 23],
      [3, 36, 12, 8, 37, 13],
      // 12
      [2, 116, 92, 2, 117, 93],
      [6, 58, 36, 2, 59, 37],
      [4, 46, 20, 6, 47, 21],
      [7, 42, 14, 4, 43, 15],
      // 13
      [4, 133, 107],
      [8, 59, 37, 1, 60, 38],
      [8, 44, 20, 4, 45, 21],
      [12, 33, 11, 4, 34, 12],
      // 14
      [3, 145, 115, 1, 146, 116],
      [4, 64, 40, 5, 65, 41],
      [11, 36, 16, 5, 37, 17],
      [11, 36, 12, 5, 37, 13],
      // 15
      [5, 109, 87, 1, 110, 88],
      [5, 65, 41, 5, 66, 42],
      [5, 54, 24, 7, 55, 25],
      [11, 36, 12],
      // 16
      [5, 122, 98, 1, 123, 99],
      [7, 73, 45, 3, 74, 46],
      [15, 43, 19, 2, 44, 20],
      [3, 45, 15, 13, 46, 16],
      // 17
      [1, 135, 107, 5, 136, 108],
      [10, 74, 46, 1, 75, 47],
      [1, 50, 22, 15, 51, 23],
      [2, 42, 14, 17, 43, 15],
      // 18
      [5, 150, 120, 1, 151, 121],
      [9, 69, 43, 4, 70, 44],
      [17, 50, 22, 1, 51, 23],
      [2, 42, 14, 19, 43, 15],
      // 19
      [3, 141, 113, 4, 142, 114],
      [3, 70, 44, 11, 71, 45],
      [17, 47, 21, 4, 48, 22],
      [9, 39, 13, 16, 40, 14],
      // 20
      [3, 135, 107, 5, 136, 108],
      [3, 67, 41, 13, 68, 42],
      [15, 54, 24, 5, 55, 25],
      [15, 43, 15, 10, 44, 16],
      // 21
      [4, 144, 116, 4, 145, 117],
      [17, 68, 42],
      [17, 50, 22, 6, 51, 23],
      [19, 46, 16, 6, 47, 17],
      // 22
      [2, 139, 111, 7, 140, 112],
      [17, 74, 46],
      [7, 54, 24, 16, 55, 25],
      [34, 37, 13],
      // 23
      [4, 151, 121, 5, 152, 122],
      [4, 75, 47, 14, 76, 48],
      [11, 54, 24, 14, 55, 25],
      [16, 45, 15, 14, 46, 16],
      // 24
      [6, 147, 117, 4, 148, 118],
      [6, 73, 45, 14, 74, 46],
      [11, 54, 24, 16, 55, 25],
      [30, 46, 16, 2, 47, 17],
      // 25
      [8, 132, 106, 4, 133, 107],
      [8, 75, 47, 13, 76, 48],
      [7, 54, 24, 22, 55, 25],
      [22, 45, 15, 13, 46, 16],
      // 26
      [10, 142, 114, 2, 143, 115],
      [19, 74, 46, 4, 75, 47],
      [28, 50, 22, 6, 51, 23],
      [33, 46, 16, 4, 47, 17],
      // 27
      [8, 152, 122, 4, 153, 123],
      [22, 73, 45, 3, 74, 46],
      [8, 53, 23, 26, 54, 24],
      [12, 45, 15, 28, 46, 16],
      // 28
      [3, 147, 117, 10, 148, 118],
      [3, 73, 45, 23, 74, 46],
      [4, 54, 24, 31, 55, 25],
      [11, 45, 15, 31, 46, 16],
      // 29
      [7, 146, 116, 7, 147, 117],
      [21, 73, 45, 7, 74, 46],
      [1, 53, 23, 37, 54, 24],
      [19, 45, 15, 26, 46, 16],
      // 30
      [5, 145, 115, 10, 146, 116],
      [19, 75, 47, 10, 76, 48],
      [15, 54, 24, 25, 55, 25],
      [23, 45, 15, 25, 46, 16],
      // 31
      [13, 145, 115, 3, 146, 116],
      [2, 74, 46, 29, 75, 47],
      [42, 54, 24, 1, 55, 25],
      [23, 45, 15, 28, 46, 16],
      // 32
      [17, 145, 115],
      [10, 74, 46, 23, 75, 47],
      [10, 54, 24, 35, 55, 25],
      [19, 45, 15, 35, 46, 16],
      // 33
      [17, 145, 115, 1, 146, 116],
      [14, 74, 46, 21, 75, 47],
      [29, 54, 24, 19, 55, 25],
      [11, 45, 15, 46, 46, 16],
      // 34
      [13, 145, 115, 6, 146, 116],
      [14, 74, 46, 23, 75, 47],
      [44, 54, 24, 7, 55, 25],
      [59, 46, 16, 1, 47, 17],
      // 35
      [12, 151, 121, 7, 152, 122],
      [12, 75, 47, 26, 76, 48],
      [39, 54, 24, 14, 55, 25],
      [22, 45, 15, 41, 46, 16],
      // 36
      [6, 151, 121, 14, 152, 122],
      [6, 75, 47, 34, 76, 48],
      [46, 54, 24, 10, 55, 25],
      [2, 45, 15, 64, 46, 16],
      // 37
      [17, 152, 122, 4, 153, 123],
      [29, 74, 46, 14, 75, 47],
      [49, 54, 24, 10, 55, 25],
      [24, 45, 15, 46, 46, 16],
      // 38
      [4, 152, 122, 18, 153, 123],
      [13, 74, 46, 32, 75, 47],
      [48, 54, 24, 14, 55, 25],
      [42, 45, 15, 32, 46, 16],
      // 39
      [20, 147, 117, 4, 148, 118],
      [40, 75, 47, 7, 76, 48],
      [43, 54, 24, 22, 55, 25],
      [10, 45, 15, 67, 46, 16],
      // 40
      [19, 148, 118, 6, 149, 119],
      [18, 75, 47, 31, 76, 48],
      [34, 54, 24, 34, 55, 25],
      [20, 45, 15, 61, 46, 16]
    ];
    QRRSBlock2.getRSBlocks = function(typeNumber, errorCorrectLevel) {
      var rsBlock = QRRSBlock2.getRsBlockTable(typeNumber, errorCorrectLevel);
      if (rsBlock === void 0) {
        throw new Error("bad rs block @ typeNumber:" + typeNumber + "/errorCorrectLevel:" + errorCorrectLevel);
      }
      var length = rsBlock.length / 3;
      var list = [];
      for (var i = 0; i < length; i++) {
        var count = rsBlock[i * 3 + 0];
        var totalCount = rsBlock[i * 3 + 1];
        var dataCount = rsBlock[i * 3 + 2];
        for (var j = 0; j < count; j++) {
          list.push(new QRRSBlock2(totalCount, dataCount));
        }
      }
      return list;
    };
    QRRSBlock2.getRsBlockTable = function(typeNumber, errorCorrectLevel) {
      switch (errorCorrectLevel) {
        case QRErrorCorrectLevel.L:
          return QRRSBlock2.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
        case QRErrorCorrectLevel.M:
          return QRRSBlock2.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
        case QRErrorCorrectLevel.Q:
          return QRRSBlock2.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
        case QRErrorCorrectLevel.H:
          return QRRSBlock2.RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
        default:
          return void 0;
      }
    };
    module.exports = QRRSBlock2;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRBitBuffer.js
var require_QRBitBuffer = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/QRBitBuffer.js"(exports, module) {
    function QRBitBuffer() {
      this.buffer = [];
      this.length = 0;
    }
    QRBitBuffer.prototype = {
      get: function(index) {
        var bufIndex = Math.floor(index / 8);
        return (this.buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
      },
      put: function(num, length) {
        for (var i = 0; i < length; i++) {
          this.putBit((num >>> length - i - 1 & 1) == 1);
        }
      },
      getLengthInBits: function() {
        return this.length;
      },
      putBit: function(bit) {
        var bufIndex = Math.floor(this.length / 8);
        if (this.buffer.length <= bufIndex) {
          this.buffer.push(0);
        }
        if (bit) {
          this.buffer[bufIndex] |= 128 >>> this.length % 8;
        }
        this.length++;
      }
    };
    module.exports = QRBitBuffer;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/index.js
var require_QRCode = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/vendor/QRCode/index.js"(exports, module) {
    var QR8bitByte = require_QR8bitByte();
    var QRUtil2 = require_QRUtil();
    var QRPolynomial = require_QRPolynomial();
    var QRRSBlock2 = require_QRRSBlock();
    var QRBitBuffer = require_QRBitBuffer();
    function QRCode(typeNumber, errorCorrectLevel) {
      this.typeNumber = typeNumber;
      this.errorCorrectLevel = errorCorrectLevel;
      this.modules = null;
      this.moduleCount = 0;
      this.dataCache = null;
      this.dataList = [];
    }
    QRCode.prototype = {
      addData: function(data) {
        var newData = new QR8bitByte(data);
        this.dataList.push(newData);
        this.dataCache = null;
      },
      isDark: function(row, col) {
        if (row < 0 || this.moduleCount <= row || col < 0 || this.moduleCount <= col) {
          throw new Error(row + "," + col);
        }
        return this.modules[row][col];
      },
      getModuleCount: function() {
        return this.moduleCount;
      },
      make: function() {
        if (this.typeNumber < 1) {
          var typeNumber = 1;
          for (typeNumber = 1; typeNumber < 40; typeNumber++) {
            var rsBlocks = QRRSBlock2.getRSBlocks(typeNumber, this.errorCorrectLevel);
            var buffer = new QRBitBuffer();
            var totalDataCount = 0;
            for (var i = 0; i < rsBlocks.length; i++) {
              totalDataCount += rsBlocks[i].dataCount;
            }
            for (var x = 0; x < this.dataList.length; x++) {
              var data = this.dataList[x];
              buffer.put(data.mode, 4);
              buffer.put(data.getLength(), QRUtil2.getLengthInBits(data.mode, typeNumber));
              data.write(buffer);
            }
            if (buffer.getLengthInBits() <= totalDataCount * 8)
              break;
          }
          this.typeNumber = typeNumber;
        }
        this.makeImpl(false, this.getBestMaskPattern());
      },
      makeImpl: function(test, maskPattern) {
        this.moduleCount = this.typeNumber * 4 + 17;
        this.modules = new Array(this.moduleCount);
        for (var row = 0; row < this.moduleCount; row++) {
          this.modules[row] = new Array(this.moduleCount);
          for (var col = 0; col < this.moduleCount; col++) {
            this.modules[row][col] = null;
          }
        }
        this.setupPositionProbePattern(0, 0);
        this.setupPositionProbePattern(this.moduleCount - 7, 0);
        this.setupPositionProbePattern(0, this.moduleCount - 7);
        this.setupPositionAdjustPattern();
        this.setupTimingPattern();
        this.setupTypeInfo(test, maskPattern);
        if (this.typeNumber >= 7) {
          this.setupTypeNumber(test);
        }
        if (this.dataCache === null) {
          this.dataCache = QRCode.createData(this.typeNumber, this.errorCorrectLevel, this.dataList);
        }
        this.mapData(this.dataCache, maskPattern);
      },
      setupPositionProbePattern: function(row, col) {
        for (var r = -1; r <= 7; r++) {
          if (row + r <= -1 || this.moduleCount <= row + r) continue;
          for (var c = -1; c <= 7; c++) {
            if (col + c <= -1 || this.moduleCount <= col + c) continue;
            if (0 <= r && r <= 6 && (c === 0 || c === 6) || 0 <= c && c <= 6 && (r === 0 || r === 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
              this.modules[row + r][col + c] = true;
            } else {
              this.modules[row + r][col + c] = false;
            }
          }
        }
      },
      getBestMaskPattern: function() {
        var minLostPoint = 0;
        var pattern = 0;
        for (var i = 0; i < 8; i++) {
          this.makeImpl(true, i);
          var lostPoint = QRUtil2.getLostPoint(this);
          if (i === 0 || minLostPoint > lostPoint) {
            minLostPoint = lostPoint;
            pattern = i;
          }
        }
        return pattern;
      },
      createMovieClip: function(target_mc, instance_name, depth) {
        var qr_mc = target_mc.createEmptyMovieClip(instance_name, depth);
        var cs = 1;
        this.make();
        for (var row = 0; row < this.modules.length; row++) {
          var y = row * cs;
          for (var col = 0; col < this.modules[row].length; col++) {
            var x = col * cs;
            var dark = this.modules[row][col];
            if (dark) {
              qr_mc.beginFill(0, 100);
              qr_mc.moveTo(x, y);
              qr_mc.lineTo(x + cs, y);
              qr_mc.lineTo(x + cs, y + cs);
              qr_mc.lineTo(x, y + cs);
              qr_mc.endFill();
            }
          }
        }
        return qr_mc;
      },
      setupTimingPattern: function() {
        for (var r = 8; r < this.moduleCount - 8; r++) {
          if (this.modules[r][6] !== null) {
            continue;
          }
          this.modules[r][6] = r % 2 === 0;
        }
        for (var c = 8; c < this.moduleCount - 8; c++) {
          if (this.modules[6][c] !== null) {
            continue;
          }
          this.modules[6][c] = c % 2 === 0;
        }
      },
      setupPositionAdjustPattern: function() {
        var pos = QRUtil2.getPatternPosition(this.typeNumber);
        for (var i = 0; i < pos.length; i++) {
          for (var j = 0; j < pos.length; j++) {
            var row = pos[i];
            var col = pos[j];
            if (this.modules[row][col] !== null) {
              continue;
            }
            for (var r = -2; r <= 2; r++) {
              for (var c = -2; c <= 2; c++) {
                if (Math.abs(r) === 2 || Math.abs(c) === 2 || r === 0 && c === 0) {
                  this.modules[row + r][col + c] = true;
                } else {
                  this.modules[row + r][col + c] = false;
                }
              }
            }
          }
        }
      },
      setupTypeNumber: function(test) {
        var bits = QRUtil2.getBCHTypeNumber(this.typeNumber);
        var mod;
        for (var i = 0; i < 18; i++) {
          mod = !test && (bits >> i & 1) === 1;
          this.modules[Math.floor(i / 3)][i % 3 + this.moduleCount - 8 - 3] = mod;
        }
        for (var x = 0; x < 18; x++) {
          mod = !test && (bits >> x & 1) === 1;
          this.modules[x % 3 + this.moduleCount - 8 - 3][Math.floor(x / 3)] = mod;
        }
      },
      setupTypeInfo: function(test, maskPattern) {
        var data = this.errorCorrectLevel << 3 | maskPattern;
        var bits = QRUtil2.getBCHTypeInfo(data);
        var mod;
        for (var v = 0; v < 15; v++) {
          mod = !test && (bits >> v & 1) === 1;
          if (v < 6) {
            this.modules[v][8] = mod;
          } else if (v < 8) {
            this.modules[v + 1][8] = mod;
          } else {
            this.modules[this.moduleCount - 15 + v][8] = mod;
          }
        }
        for (var h = 0; h < 15; h++) {
          mod = !test && (bits >> h & 1) === 1;
          if (h < 8) {
            this.modules[8][this.moduleCount - h - 1] = mod;
          } else if (h < 9) {
            this.modules[8][15 - h - 1 + 1] = mod;
          } else {
            this.modules[8][15 - h - 1] = mod;
          }
        }
        this.modules[this.moduleCount - 8][8] = !test;
      },
      mapData: function(data, maskPattern) {
        var inc = -1;
        var row = this.moduleCount - 1;
        var bitIndex = 7;
        var byteIndex = 0;
        for (var col = this.moduleCount - 1; col > 0; col -= 2) {
          if (col === 6) col--;
          while (true) {
            for (var c = 0; c < 2; c++) {
              if (this.modules[row][col - c] === null) {
                var dark = false;
                if (byteIndex < data.length) {
                  dark = (data[byteIndex] >>> bitIndex & 1) === 1;
                }
                var mask = QRUtil2.getMask(maskPattern, row, col - c);
                if (mask) {
                  dark = !dark;
                }
                this.modules[row][col - c] = dark;
                bitIndex--;
                if (bitIndex === -1) {
                  byteIndex++;
                  bitIndex = 7;
                }
              }
            }
            row += inc;
            if (row < 0 || this.moduleCount <= row) {
              row -= inc;
              inc = -inc;
              break;
            }
          }
        }
      }
    };
    QRCode.PAD0 = 236;
    QRCode.PAD1 = 17;
    QRCode.createData = function(typeNumber, errorCorrectLevel, dataList) {
      var rsBlocks = QRRSBlock2.getRSBlocks(typeNumber, errorCorrectLevel);
      var buffer = new QRBitBuffer();
      for (var i = 0; i < dataList.length; i++) {
        var data = dataList[i];
        buffer.put(data.mode, 4);
        buffer.put(data.getLength(), QRUtil2.getLengthInBits(data.mode, typeNumber));
        data.write(buffer);
      }
      var totalDataCount = 0;
      for (var x = 0; x < rsBlocks.length; x++) {
        totalDataCount += rsBlocks[x].dataCount;
      }
      if (buffer.getLengthInBits() > totalDataCount * 8) {
        throw new Error("code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")");
      }
      if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
        buffer.put(0, 4);
      }
      while (buffer.getLengthInBits() % 8 !== 0) {
        buffer.putBit(false);
      }
      while (true) {
        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(QRCode.PAD0, 8);
        if (buffer.getLengthInBits() >= totalDataCount * 8) {
          break;
        }
        buffer.put(QRCode.PAD1, 8);
      }
      return QRCode.createBytes(buffer, rsBlocks);
    };
    QRCode.createBytes = function(buffer, rsBlocks) {
      var offset = 0;
      var maxDcCount = 0;
      var maxEcCount = 0;
      var dcdata = new Array(rsBlocks.length);
      var ecdata = new Array(rsBlocks.length);
      for (var r = 0; r < rsBlocks.length; r++) {
        var dcCount = rsBlocks[r].dataCount;
        var ecCount = rsBlocks[r].totalCount - dcCount;
        maxDcCount = Math.max(maxDcCount, dcCount);
        maxEcCount = Math.max(maxEcCount, ecCount);
        dcdata[r] = new Array(dcCount);
        for (var i = 0; i < dcdata[r].length; i++) {
          dcdata[r][i] = 255 & buffer.buffer[i + offset];
        }
        offset += dcCount;
        var rsPoly = QRUtil2.getErrorCorrectPolynomial(ecCount);
        var rawPoly = new QRPolynomial(dcdata[r], rsPoly.getLength() - 1);
        var modPoly = rawPoly.mod(rsPoly);
        ecdata[r] = new Array(rsPoly.getLength() - 1);
        for (var x = 0; x < ecdata[r].length; x++) {
          var modIndex = x + modPoly.getLength() - ecdata[r].length;
          ecdata[r][x] = modIndex >= 0 ? modPoly.get(modIndex) : 0;
        }
      }
      var totalCodeCount = 0;
      for (var y = 0; y < rsBlocks.length; y++) {
        totalCodeCount += rsBlocks[y].totalCount;
      }
      var data = new Array(totalCodeCount);
      var index = 0;
      for (var z = 0; z < maxDcCount; z++) {
        for (var s = 0; s < rsBlocks.length; s++) {
          if (z < dcdata[s].length) {
            data[index++] = dcdata[s][z];
          }
        }
      }
      for (var xx = 0; xx < maxEcCount; xx++) {
        for (var t = 0; t < rsBlocks.length; t++) {
          if (xx < ecdata[t].length) {
            data[index++] = ecdata[t][xx];
          }
        }
      }
      return data;
    };
    module.exports = QRCode;
  }
});

// ../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/lib/main.js
var require_main = __commonJS({
  "../../node_modules/.pnpm/qrcode-terminal@0.12.0/node_modules/qrcode-terminal/lib/main.js"(exports, module) {
    var QRCode = require_QRCode();
    var QRErrorCorrectLevel = require_QRErrorCorrectLevel();
    var black = "\x1B[40m  \x1B[0m";
    var white = "\x1B[47m  \x1B[0m";
    var toCell = function(isBlack) {
      return isBlack ? black : white;
    };
    var repeat = function(color) {
      return {
        times: function(count) {
          return new Array(count).join(color);
        }
      };
    };
    var fill = function(length, value) {
      var arr = new Array(length);
      for (var i = 0; i < length; i++) {
        arr[i] = value;
      }
      return arr;
    };
    module.exports = {
      error: QRErrorCorrectLevel.L,
      generate: function(input, opts, cb) {
        if (typeof opts === "function") {
          cb = opts;
          opts = {};
        }
        var qrcode3 = new QRCode(-1, this.error);
        qrcode3.addData(input);
        qrcode3.make();
        var output = "";
        if (opts && opts.small) {
          var BLACK = true, WHITE = false;
          var moduleCount = qrcode3.getModuleCount();
          var moduleData = qrcode3.modules.slice();
          var oddRow = moduleCount % 2 === 1;
          if (oddRow) {
            moduleData.push(fill(moduleCount, WHITE));
          }
          var platte = {
            WHITE_ALL: "\u2588",
            WHITE_BLACK: "\u2580",
            BLACK_WHITE: "\u2584",
            BLACK_ALL: " "
          };
          var borderTop = repeat(platte.BLACK_WHITE).times(moduleCount + 3);
          var borderBottom = repeat(platte.WHITE_BLACK).times(moduleCount + 3);
          output += borderTop + "\n";
          for (var row = 0; row < moduleCount; row += 2) {
            output += platte.WHITE_ALL;
            for (var col = 0; col < moduleCount; col++) {
              if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === WHITE) {
                output += platte.WHITE_ALL;
              } else if (moduleData[row][col] === WHITE && moduleData[row + 1][col] === BLACK) {
                output += platte.WHITE_BLACK;
              } else if (moduleData[row][col] === BLACK && moduleData[row + 1][col] === WHITE) {
                output += platte.BLACK_WHITE;
              } else {
                output += platte.BLACK_ALL;
              }
            }
            output += platte.WHITE_ALL + "\n";
          }
          if (!oddRow) {
            output += borderBottom;
          }
        } else {
          var border = repeat(white).times(qrcode3.getModuleCount() + 3);
          output += border + "\n";
          qrcode3.modules.forEach(function(row2) {
            output += white;
            output += row2.map(toCell).join("");
            output += white + "\n";
          });
          output += border;
        }
        if (cb) cb(output);
        else console.log(output);
      },
      setErrorLevel: function(error) {
        this.error = QRErrorCorrectLevel[error] || this.error;
      }
    };
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/constants.js
var require_constants = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/constants.js"(exports, module) {
    "use strict";
    var BINARY_TYPES = ["nodebuffer", "arraybuffer", "fragments"];
    var hasBlob = typeof Blob !== "undefined";
    if (hasBlob) BINARY_TYPES.push("blob");
    module.exports = {
      BINARY_TYPES,
      CLOSE_TIMEOUT: 3e4,
      EMPTY_BUFFER: Buffer.alloc(0),
      GUID: "258EAFA5-E914-47DA-95CA-C5AB0DC85B11",
      hasBlob,
      kForOnEventAttribute: /* @__PURE__ */ Symbol("kIsForOnEventAttribute"),
      kListener: /* @__PURE__ */ Symbol("kListener"),
      kStatusCode: /* @__PURE__ */ Symbol("status-code"),
      kWebSocket: /* @__PURE__ */ Symbol("websocket"),
      NOOP: () => {
      }
    };
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/buffer-util.js
var require_buffer_util = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/buffer-util.js"(exports, module) {
    "use strict";
    var { websocketMask, websocketUnmask } = __require("http");
    var {
      types: { isAnyArrayBuffer }
    } = __require("util");
    var { EMPTY_BUFFER } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    function concat(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) return list[0];
      const target = Buffer.allocUnsafe(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function concatSlow(list, totalLength) {
      if (list.length === 0) return EMPTY_BUFFER;
      if (list.length === 1) {
        const buf = list[0];
        if (buf.length === buf.buffer.byteLength) return buf;
        const target2 = Buffer.allocUnsafeSlow(buf.length);
        target2.set(buf);
        return target2;
      }
      const target = Buffer.allocUnsafeSlow(totalLength);
      let offset = 0;
      for (let i = 0; i < list.length; i++) {
        const buf = list[i];
        target.set(buf, offset);
        offset += buf.length;
      }
      if (offset < totalLength) {
        return new FastBuffer(target.buffer, target.byteOffset, offset);
      }
      return target;
    }
    function _mask(source, mask, output, offset, length) {
      for (let i = 0; i < length; i++) {
        output[offset + i] = source[i] ^ mask[i & 3];
      }
    }
    function _unmask(buffer, mask) {
      for (let i = 0; i < buffer.length; i++) {
        buffer[i] ^= mask[i & 3];
      }
    }
    function toArrayBuffer(buf) {
      if (buf.length === buf.buffer.byteLength) {
        return buf.buffer;
      }
      return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length);
    }
    function toBuffer(data) {
      toBuffer.readOnly = true;
      if (Buffer.isBuffer(data)) return data;
      let buf;
      if (isAnyArrayBuffer(data)) {
        buf = new FastBuffer(data);
      } else if (ArrayBuffer.isView(data)) {
        buf = new FastBuffer(data.buffer, data.byteOffset, data.byteLength);
      } else {
        buf = Buffer.from(data);
        toBuffer.readOnly = false;
      }
      return buf;
    }
    module.exports = {
      concat,
      concatSlow,
      mask: _mask,
      toArrayBuffer,
      toBuffer,
      unmask: _unmask
    };
    if (websocketMask) {
      module.exports.mask = function(source, mask, output, offset, length) {
        if (length < 24) _mask(source, mask, output, offset, length);
        else websocketMask(source, mask, output, offset, length);
      };
      module.exports.unmask = function(buffer, mask) {
        if (buffer.length < 24) _unmask(buffer, mask);
        else websocketUnmask(buffer, mask);
      };
    } else if (!process.env.WS_NO_BUFFER_UTIL) {
      try {
        const bufferUtil = __require("bufferutil");
        module.exports.mask = function(source, mask, output, offset, length) {
          if (length < 48) _mask(source, mask, output, offset, length);
          else bufferUtil.mask(source, mask, output, offset, length);
        };
        module.exports.unmask = function(buffer, mask) {
          if (buffer.length < 32) _unmask(buffer, mask);
          else bufferUtil.unmask(buffer, mask);
        };
      } catch (e) {
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/limiter.js
var require_limiter = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/limiter.js"(exports, module) {
    "use strict";
    var kDone = /* @__PURE__ */ Symbol("kDone");
    var kRun = /* @__PURE__ */ Symbol("kRun");
    var Limiter = class {
      /**
       * Creates a new `Limiter`.
       *
       * @param {Number} [concurrency=Infinity] The maximum number of jobs allowed
       *     to run concurrently
       */
      constructor(concurrency) {
        this[kDone] = () => {
          this.pending--;
          this[kRun]();
        };
        this.concurrency = concurrency || Infinity;
        this.jobs = [];
        this.pending = 0;
      }
      /**
       * Adds a job to the queue.
       *
       * @param {Function} job The job to run
       * @public
       */
      add(job) {
        this.jobs.push(job);
        this[kRun]();
      }
      /**
       * Removes a job from the queue and runs it if possible.
       *
       * @private
       */
      [kRun]() {
        if (this.pending === this.concurrency) return;
        if (this.jobs.length) {
          const job = this.jobs.shift();
          this.pending++;
          job(this[kDone]);
        }
      }
    };
    module.exports = Limiter;
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/permessage-deflate.js
var require_permessage_deflate = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/permessage-deflate.js"(exports, module) {
    "use strict";
    var zlib = __require("zlib");
    var bufferUtil = require_buffer_util();
    var Limiter = require_limiter();
    var { kStatusCode } = require_constants();
    var FastBuffer = Buffer[Symbol.species];
    var TRAILER = Buffer.from([0, 0, 255, 255]);
    var kPerMessageDeflate = /* @__PURE__ */ Symbol("permessage-deflate");
    var kTotalLength = /* @__PURE__ */ Symbol("total-length");
    var kCallback = /* @__PURE__ */ Symbol("callback");
    var kBuffers = /* @__PURE__ */ Symbol("buffers");
    var kError = /* @__PURE__ */ Symbol("error");
    var windowBitsRegex = /^(?:[89]|1[0-5])$/;
    var zlibLimiter;
    var PerMessageDeflate2 = class {
      /**
       * Creates a PerMessageDeflate instance.
       *
       * @param {Object} [options] Configuration options
       * @param {(Boolean|Number)} [options.clientMaxWindowBits] Advertise support
       *     for, or request, a custom client window size
       * @param {Boolean} [options.clientNoContextTakeover=false] Advertise/
       *     acknowledge disabling of client context takeover
       * @param {Number} [options.concurrencyLimit=10] The number of concurrent
       *     calls to zlib
       * @param {Boolean} [options.isServer=false] Create the instance in either
       *     server or client mode
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {(Boolean|Number)} [options.serverMaxWindowBits] Request/confirm the
       *     use of a custom server window size
       * @param {Boolean} [options.serverNoContextTakeover=false] Request/accept
       *     disabling of server context takeover
       * @param {Number} [options.threshold=1024] Size (in bytes) below which
       *     messages should not be compressed if context takeover is disabled
       * @param {Object} [options.zlibDeflateOptions] Options to pass to zlib on
       *     deflate
       * @param {Object} [options.zlibInflateOptions] Options to pass to zlib on
       *     inflate
       */
      constructor(options) {
        this._options = options || {};
        this._threshold = this._options.threshold !== void 0 ? this._options.threshold : 1024;
        this._maxPayload = this._options.maxPayload | 0;
        this._isServer = !!this._options.isServer;
        this._deflate = null;
        this._inflate = null;
        this.params = null;
        if (!zlibLimiter) {
          const concurrency = this._options.concurrencyLimit !== void 0 ? this._options.concurrencyLimit : 10;
          zlibLimiter = new Limiter(concurrency);
        }
      }
      /**
       * @type {String}
       */
      static get extensionName() {
        return "permessage-deflate";
      }
      /**
       * Create an extension negotiation offer.
       *
       * @return {Object} Extension parameters
       * @public
       */
      offer() {
        const params = {};
        if (this._options.serverNoContextTakeover) {
          params.server_no_context_takeover = true;
        }
        if (this._options.clientNoContextTakeover) {
          params.client_no_context_takeover = true;
        }
        if (this._options.serverMaxWindowBits) {
          params.server_max_window_bits = this._options.serverMaxWindowBits;
        }
        if (this._options.clientMaxWindowBits) {
          params.client_max_window_bits = this._options.clientMaxWindowBits;
        } else if (this._options.clientMaxWindowBits == null) {
          params.client_max_window_bits = true;
        }
        return params;
      }
      /**
       * Accept an extension negotiation offer/response.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Object} Accepted configuration
       * @public
       */
      accept(configurations) {
        configurations = this.normalizeParams(configurations);
        this.params = this._isServer ? this.acceptAsServer(configurations) : this.acceptAsClient(configurations);
        return this.params;
      }
      /**
       * Releases all resources used by the extension.
       *
       * @public
       */
      cleanup() {
        if (this._inflate) {
          this._inflate.close();
          this._inflate = null;
        }
        if (this._deflate) {
          const callback = this._deflate[kCallback];
          this._deflate.close();
          this._deflate = null;
          if (callback) {
            callback(
              new Error(
                "The deflate stream was closed while data was being processed"
              )
            );
          }
        }
      }
      /**
       *  Accept an extension negotiation offer.
       *
       * @param {Array} offers The extension negotiation offers
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsServer(offers) {
        const opts = this._options;
        const accepted = offers.find((params) => {
          if (opts.serverNoContextTakeover === false && params.server_no_context_takeover || params.server_max_window_bits && (opts.serverMaxWindowBits === false || typeof opts.serverMaxWindowBits === "number" && opts.serverMaxWindowBits > params.server_max_window_bits) || typeof opts.clientMaxWindowBits === "number" && (typeof params.client_max_window_bits === "number" ? opts.clientMaxWindowBits > params.client_max_window_bits : !params.client_max_window_bits)) {
            return false;
          }
          return true;
        });
        if (!accepted) {
          throw new Error("None of the extension offers can be accepted");
        }
        if (opts.serverNoContextTakeover) {
          accepted.server_no_context_takeover = true;
        }
        if (opts.clientNoContextTakeover) {
          accepted.client_no_context_takeover = true;
        }
        if (typeof opts.serverMaxWindowBits === "number") {
          accepted.server_max_window_bits = opts.serverMaxWindowBits;
        }
        if (typeof opts.clientMaxWindowBits === "number") {
          accepted.client_max_window_bits = opts.clientMaxWindowBits;
        } else if (accepted.client_max_window_bits === true || opts.clientMaxWindowBits === false) {
          delete accepted.client_max_window_bits;
        }
        return accepted;
      }
      /**
       * Accept the extension negotiation response.
       *
       * @param {Array} response The extension negotiation response
       * @return {Object} Accepted configuration
       * @private
       */
      acceptAsClient(response) {
        const params = response[0];
        if (this._options.clientNoContextTakeover === false && params.client_no_context_takeover) {
          throw new Error('Unexpected parameter "client_no_context_takeover"');
        }
        if (!params.client_max_window_bits) {
          if (typeof this._options.clientMaxWindowBits === "number") {
            params.client_max_window_bits = this._options.clientMaxWindowBits;
          }
        } else if (this._options.clientMaxWindowBits === false || typeof this._options.clientMaxWindowBits === "number" && params.client_max_window_bits > this._options.clientMaxWindowBits) {
          throw new Error(
            'Unexpected or invalid parameter "client_max_window_bits"'
          );
        }
        return params;
      }
      /**
       * Normalize parameters.
       *
       * @param {Array} configurations The extension negotiation offers/response
       * @return {Array} The offers/response with normalized parameters
       * @private
       */
      normalizeParams(configurations) {
        configurations.forEach((params) => {
          Object.keys(params).forEach((key) => {
            let value = params[key];
            if (value.length > 1) {
              throw new Error(`Parameter "${key}" must have only a single value`);
            }
            value = value[0];
            if (key === "client_max_window_bits") {
              if (value !== true) {
                if (!windowBitsRegex.test(value)) {
                  throw new TypeError(
                    `Invalid value for parameter "${key}": ${value}`
                  );
                }
                value = +value;
              } else if (!this._isServer) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else if (key === "server_max_window_bits") {
              if (!windowBitsRegex.test(value)) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
              value = +value;
            } else if (key === "client_no_context_takeover" || key === "server_no_context_takeover") {
              if (value !== true) {
                throw new TypeError(
                  `Invalid value for parameter "${key}": ${value}`
                );
              }
            } else {
              throw new Error(`Unknown parameter "${key}"`);
            }
            params[key] = value;
          });
        });
        return configurations;
      }
      /**
       * Decompress data. Concurrency limited.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      decompress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._decompress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Compress data. Concurrency limited.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @public
       */
      compress(data, fin, callback) {
        zlibLimiter.add((done) => {
          this._compress(data, fin, (err, result) => {
            done();
            callback(err, result);
          });
        });
      }
      /**
       * Decompress data.
       *
       * @param {Buffer} data Compressed data
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _decompress(data, fin, callback) {
        const endpoint = this._isServer ? "client" : "server";
        if (!this._inflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._inflate = zlib.createInflateRaw({
            ...this._options.zlibInflateOptions,
            windowBits
          });
          this._inflate[kPerMessageDeflate] = this;
          this._inflate[kTotalLength] = 0;
          this._inflate[kBuffers] = [];
          this._inflate.on("error", inflateOnError);
          this._inflate.on("data", inflateOnData);
        }
        this._inflate[kCallback] = callback;
        this._inflate.write(data);
        if (fin) this._inflate.write(TRAILER);
        this._inflate.flush(() => {
          const err = this._inflate[kError];
          if (err) {
            this._inflate.close();
            this._inflate = null;
            callback(err);
            return;
          }
          const concat = fin ? bufferUtil.concat : bufferUtil.concatSlow;
          const data2 = concat(this._inflate[kBuffers], this._inflate[kTotalLength]);
          if (this._inflate._readableState.endEmitted) {
            this._inflate.close();
            this._inflate = null;
          } else {
            this._inflate[kTotalLength] = 0;
            this._inflate[kBuffers] = [];
            if (fin && this.params[`${endpoint}_no_context_takeover`]) {
              this._inflate.reset();
            }
          }
          callback(null, data2);
        });
      }
      /**
       * Compress data.
       *
       * @param {(Buffer|String)} data Data to compress
       * @param {Boolean} fin Specifies whether or not this is the last fragment
       * @param {Function} callback Callback
       * @private
       */
      _compress(data, fin, callback) {
        const endpoint = this._isServer ? "server" : "client";
        if (!this._deflate) {
          const key = `${endpoint}_max_window_bits`;
          const windowBits = typeof this.params[key] !== "number" ? zlib.Z_DEFAULT_WINDOWBITS : this.params[key];
          this._deflate = zlib.createDeflateRaw({
            ...this._options.zlibDeflateOptions,
            windowBits
          });
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          this._deflate.on("data", deflateOnData);
        }
        this._deflate[kCallback] = callback;
        this._deflate.write(data);
        this._deflate.flush(zlib.Z_SYNC_FLUSH, () => {
          if (!this._deflate) {
            return;
          }
          let data2 = bufferUtil.concat(
            this._deflate[kBuffers],
            this._deflate[kTotalLength]
          );
          if (fin) {
            data2 = new FastBuffer(data2.buffer, data2.byteOffset, data2.length - 4);
          }
          this._deflate[kCallback] = null;
          this._deflate[kTotalLength] = 0;
          this._deflate[kBuffers] = [];
          if (fin && this.params[`${endpoint}_no_context_takeover`]) {
            this._deflate.reset();
          }
          callback(null, data2);
        });
      }
    };
    module.exports = PerMessageDeflate2;
    function deflateOnData(chunk2) {
      this[kBuffers].push(chunk2);
      this[kTotalLength] += chunk2.length;
    }
    function inflateOnData(chunk2) {
      this[kTotalLength] += chunk2.length;
      if (this[kPerMessageDeflate]._maxPayload < 1 || this[kTotalLength] <= this[kPerMessageDeflate]._maxPayload) {
        this[kBuffers].push(chunk2);
        return;
      }
      this[kError] = new RangeError("Max payload size exceeded");
      this[kError].code = "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH";
      this[kError][kStatusCode] = 1009;
      this.removeListener("data", inflateOnData);
      this.reset();
    }
    function inflateOnError(err) {
      this[kPerMessageDeflate]._inflate = null;
      if (this[kError]) {
        this[kCallback](this[kError]);
        return;
      }
      err[kStatusCode] = 1007;
      this[kCallback](err);
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/validation.js
var require_validation = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/validation.js"(exports, module) {
    "use strict";
    var { isUtf8 } = __require("buffer");
    var { hasBlob } = require_constants();
    var tokenChars = [
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 0 - 15
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
      // 16 - 31
      0,
      1,
      0,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      1,
      1,
      0,
      1,
      1,
      0,
      // 32 - 47
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      0,
      0,
      0,
      // 48 - 63
      0,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 64 - 79
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      0,
      0,
      1,
      1,
      // 80 - 95
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      // 96 - 111
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      1,
      0,
      1,
      0,
      1,
      0
      // 112 - 127
    ];
    function isValidStatusCode(code) {
      return code >= 1e3 && code <= 1014 && code !== 1004 && code !== 1005 && code !== 1006 || code >= 3e3 && code <= 4999;
    }
    function _isValidUTF8(buf) {
      const len = buf.length;
      let i = 0;
      while (i < len) {
        if ((buf[i] & 128) === 0) {
          i++;
        } else if ((buf[i] & 224) === 192) {
          if (i + 1 === len || (buf[i + 1] & 192) !== 128 || (buf[i] & 254) === 192) {
            return false;
          }
          i += 2;
        } else if ((buf[i] & 240) === 224) {
          if (i + 2 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || buf[i] === 224 && (buf[i + 1] & 224) === 128 || // Overlong
          buf[i] === 237 && (buf[i + 1] & 224) === 160) {
            return false;
          }
          i += 3;
        } else if ((buf[i] & 248) === 240) {
          if (i + 3 >= len || (buf[i + 1] & 192) !== 128 || (buf[i + 2] & 192) !== 128 || (buf[i + 3] & 192) !== 128 || buf[i] === 240 && (buf[i + 1] & 240) === 128 || // Overlong
          buf[i] === 244 && buf[i + 1] > 143 || buf[i] > 244) {
            return false;
          }
          i += 4;
        } else {
          return false;
        }
      }
      return true;
    }
    function isBlob(value) {
      return hasBlob && typeof value === "object" && typeof value.arrayBuffer === "function" && typeof value.type === "string" && typeof value.stream === "function" && (value[Symbol.toStringTag] === "Blob" || value[Symbol.toStringTag] === "File");
    }
    module.exports = {
      isBlob,
      isValidStatusCode,
      isValidUTF8: _isValidUTF8,
      tokenChars
    };
    if (isUtf8) {
      module.exports.isValidUTF8 = function(buf) {
        return buf.length < 24 ? _isValidUTF8(buf) : isUtf8(buf);
      };
    } else if (!process.env.WS_NO_UTF_8_VALIDATE) {
      try {
        const isValidUTF8 = __require("utf-8-validate");
        module.exports.isValidUTF8 = function(buf) {
          return buf.length < 32 ? _isValidUTF8(buf) : isValidUTF8(buf);
        };
      } catch (e) {
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/receiver.js
var require_receiver = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/receiver.js"(exports, module) {
    "use strict";
    var { Writable } = __require("stream");
    var PerMessageDeflate2 = require_permessage_deflate();
    var {
      BINARY_TYPES,
      EMPTY_BUFFER,
      kStatusCode,
      kWebSocket
    } = require_constants();
    var { concat, toArrayBuffer, unmask } = require_buffer_util();
    var { isValidStatusCode, isValidUTF8 } = require_validation();
    var FastBuffer = Buffer[Symbol.species];
    var GET_INFO = 0;
    var GET_PAYLOAD_LENGTH_16 = 1;
    var GET_PAYLOAD_LENGTH_64 = 2;
    var GET_MASK = 3;
    var GET_DATA = 4;
    var INFLATING = 5;
    var DEFER_EVENT = 6;
    var Receiver2 = class extends Writable {
      /**
       * Creates a Receiver instance.
       *
       * @param {Object} [options] Options object
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {String} [options.binaryType=nodebuffer] The type for binary data
       * @param {Object} [options.extensions] An object containing the negotiated
       *     extensions
       * @param {Boolean} [options.isServer=false] Specifies whether to operate in
       *     client or server mode
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message length
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       */
      constructor(options = {}) {
        super();
        this._allowSynchronousEvents = options.allowSynchronousEvents !== void 0 ? options.allowSynchronousEvents : true;
        this._binaryType = options.binaryType || BINARY_TYPES[0];
        this._extensions = options.extensions || {};
        this._isServer = !!options.isServer;
        this._maxBufferedChunks = options.maxBufferedChunks | 0;
        this._maxFragments = options.maxFragments | 0;
        this._maxPayload = options.maxPayload | 0;
        this._skipUTF8Validation = !!options.skipUTF8Validation;
        this[kWebSocket] = void 0;
        this._bufferedBytes = 0;
        this._buffers = [];
        this._compressed = false;
        this._payloadLength = 0;
        this._mask = void 0;
        this._fragmented = 0;
        this._masked = false;
        this._fin = false;
        this._opcode = 0;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._numFragments = 0;
        this._fragments = [];
        this._errored = false;
        this._loop = false;
        this._state = GET_INFO;
      }
      /**
       * Implements `Writable.prototype._write()`.
       *
       * @param {Buffer} chunk The chunk of data to write
       * @param {String} encoding The character encoding of `chunk`
       * @param {Function} cb Callback
       * @private
       */
      _write(chunk2, encoding, cb) {
        if (this._errored || this._opcode === 8 && this._state === GET_INFO) {
          cb();
          return;
        }
        if (this._maxBufferedChunks > 0 && this._buffers.length >= this._maxBufferedChunks) {
          cb(
            this.createError(
              RangeError,
              "Too many buffered chunks",
              false,
              1008,
              "WS_ERR_TOO_MANY_BUFFERED_PARTS"
            )
          );
          return;
        }
        this._bufferedBytes += chunk2.length;
        this._buffers.push(chunk2);
        this.startLoop(cb);
      }
      /**
       * Consumes `n` bytes from the buffered data.
       *
       * @param {Number} n The number of bytes to consume
       * @return {Buffer} The consumed bytes
       * @private
       */
      consume(n) {
        this._bufferedBytes -= n;
        if (n === this._buffers[0].length) {
          const buf = this._buffers.shift();
          if (!this._fin && !this._compressed && this._state === GET_DATA && buf.length !== buf.buffer.byteLength) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(buf);
            return dst2;
          }
          return buf;
        }
        if (n < this._buffers[0].length) {
          const buf = this._buffers[0];
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + n,
            buf.length - n
          );
          if (!this._fin && !this._compressed && this._state === GET_DATA) {
            const dst2 = Buffer.allocUnsafeSlow(n);
            dst2.set(new Uint8Array(buf.buffer, buf.byteOffset, n));
            return dst2;
          }
          return new FastBuffer(buf.buffer, buf.byteOffset, n);
        }
        let dst;
        if (!this._fin && !this._compressed && this._state === GET_DATA) {
          dst = Buffer.allocUnsafeSlow(n);
        } else {
          dst = Buffer.allocUnsafe(n);
        }
        do {
          const buf = this._buffers[0];
          const offset = dst.length - n;
          if (n >= buf.length) {
            dst.set(this._buffers.shift(), offset);
          } else {
            dst.set(new Uint8Array(buf.buffer, buf.byteOffset, n), offset);
            this._buffers[0] = new FastBuffer(
              buf.buffer,
              buf.byteOffset + n,
              buf.length - n
            );
          }
          n -= buf.length;
        } while (n > 0);
        return dst;
      }
      /**
       * Starts the parsing loop.
       *
       * @param {Function} cb Callback
       * @private
       */
      startLoop(cb) {
        this._loop = true;
        do {
          switch (this._state) {
            case GET_INFO:
              this.getInfo(cb);
              break;
            case GET_PAYLOAD_LENGTH_16:
              this.getPayloadLength16(cb);
              break;
            case GET_PAYLOAD_LENGTH_64:
              this.getPayloadLength64(cb);
              break;
            case GET_MASK:
              this.getMask();
              break;
            case GET_DATA:
              this.getData(cb);
              break;
            case INFLATING:
            case DEFER_EVENT:
              this._loop = false;
              return;
          }
        } while (this._loop);
        if (!this._errored) cb();
      }
      /**
       * Reads the first two bytes of a frame.
       *
       * @param {Function} cb Callback
       * @private
       */
      getInfo(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        let buf = this._buffers[0];
        if (buf.length > 2) {
          this._bufferedBytes -= 2;
          this._buffers[0] = new FastBuffer(
            buf.buffer,
            buf.byteOffset + 2,
            buf.length - 2
          );
        } else {
          buf = this.consume(2);
        }
        if ((buf[0] & 48) !== 0) {
          const error = this.createError(
            RangeError,
            "RSV2 and RSV3 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_2_3"
          );
          cb(error);
          return;
        }
        const compressed = (buf[0] & 64) === 64;
        if (compressed && !this._extensions[PerMessageDeflate2.extensionName]) {
          const error = this.createError(
            RangeError,
            "RSV1 must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_RSV_1"
          );
          cb(error);
          return;
        }
        this._fin = (buf[0] & 128) === 128;
        this._opcode = buf[0] & 15;
        this._payloadLength = buf[1] & 127;
        if (this._opcode === 0) {
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (!this._fragmented) {
            const error = this.createError(
              RangeError,
              "invalid opcode 0",
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._opcode = this._fragmented;
        } else if (this._opcode === 1 || this._opcode === 2) {
          if (this._fragmented) {
            const error = this.createError(
              RangeError,
              `invalid opcode ${this._opcode}`,
              true,
              1002,
              "WS_ERR_INVALID_OPCODE"
            );
            cb(error);
            return;
          }
          this._compressed = compressed;
        } else if (this._opcode > 7 && this._opcode < 11) {
          if (!this._fin) {
            const error = this.createError(
              RangeError,
              "FIN must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_FIN"
            );
            cb(error);
            return;
          }
          if (compressed) {
            const error = this.createError(
              RangeError,
              "RSV1 must be clear",
              true,
              1002,
              "WS_ERR_UNEXPECTED_RSV_1"
            );
            cb(error);
            return;
          }
          if (this._payloadLength > 125 || this._opcode === 8 && this._payloadLength === 1) {
            const error = this.createError(
              RangeError,
              `invalid payload length ${this._payloadLength}`,
              true,
              1002,
              "WS_ERR_INVALID_CONTROL_PAYLOAD_LENGTH"
            );
            cb(error);
            return;
          }
        } else {
          const error = this.createError(
            RangeError,
            `invalid opcode ${this._opcode}`,
            true,
            1002,
            "WS_ERR_INVALID_OPCODE"
          );
          cb(error);
          return;
        }
        if (!this._fin && !this._fragmented) this._fragmented = this._opcode;
        this._masked = (buf[1] & 128) === 128;
        if (this._isServer) {
          if (!this._masked) {
            const error = this.createError(
              RangeError,
              "MASK must be set",
              true,
              1002,
              "WS_ERR_EXPECTED_MASK"
            );
            cb(error);
            return;
          }
        } else if (this._masked) {
          const error = this.createError(
            RangeError,
            "MASK must be clear",
            true,
            1002,
            "WS_ERR_UNEXPECTED_MASK"
          );
          cb(error);
          return;
        }
        if (this._payloadLength === 126) this._state = GET_PAYLOAD_LENGTH_16;
        else if (this._payloadLength === 127) this._state = GET_PAYLOAD_LENGTH_64;
        else this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+16).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength16(cb) {
        if (this._bufferedBytes < 2) {
          this._loop = false;
          return;
        }
        this._payloadLength = this.consume(2).readUInt16BE(0);
        this.haveLength(cb);
      }
      /**
       * Gets extended payload length (7+64).
       *
       * @param {Function} cb Callback
       * @private
       */
      getPayloadLength64(cb) {
        if (this._bufferedBytes < 8) {
          this._loop = false;
          return;
        }
        const buf = this.consume(8);
        const num = buf.readUInt32BE(0);
        if (num > Math.pow(2, 53 - 32) - 1) {
          const error = this.createError(
            RangeError,
            "Unsupported WebSocket frame: payload length > 2^53 - 1",
            false,
            1009,
            "WS_ERR_UNSUPPORTED_DATA_PAYLOAD_LENGTH"
          );
          cb(error);
          return;
        }
        this._payloadLength = num * Math.pow(2, 32) + buf.readUInt32BE(4);
        this.haveLength(cb);
      }
      /**
       * Payload length has been read.
       *
       * @param {Function} cb Callback
       * @private
       */
      haveLength(cb) {
        if (this._payloadLength && this._opcode < 8) {
          this._totalPayloadLength += this._payloadLength;
          if (this._totalPayloadLength > this._maxPayload && this._maxPayload > 0) {
            const error = this.createError(
              RangeError,
              "Max payload size exceeded",
              false,
              1009,
              "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
            );
            cb(error);
            return;
          }
        }
        if (this._masked) this._state = GET_MASK;
        else this._state = GET_DATA;
      }
      /**
       * Reads mask bytes.
       *
       * @private
       */
      getMask() {
        if (this._bufferedBytes < 4) {
          this._loop = false;
          return;
        }
        this._mask = this.consume(4);
        this._state = GET_DATA;
      }
      /**
       * Reads data bytes.
       *
       * @param {Function} cb Callback
       * @private
       */
      getData(cb) {
        let data = EMPTY_BUFFER;
        if (this._payloadLength) {
          if (this._bufferedBytes < this._payloadLength) {
            this._loop = false;
            return;
          }
          data = this.consume(this._payloadLength);
          if (this._masked && (this._mask[0] | this._mask[1] | this._mask[2] | this._mask[3]) !== 0) {
            unmask(data, this._mask);
          }
        }
        this._mask = void 0;
        if (this._opcode > 7) {
          this.controlMessage(data, cb);
          return;
        }
        if (this._maxFragments > 0 && ++this._numFragments > this._maxFragments) {
          const error = this.createError(
            RangeError,
            "Too many message fragments",
            false,
            1008,
            "WS_ERR_TOO_MANY_BUFFERED_PARTS"
          );
          cb(error);
          return;
        }
        if (this._compressed) {
          this._state = INFLATING;
          this.decompress(data, cb);
          return;
        }
        if (data.length) {
          this._messageLength = this._totalPayloadLength;
          this._fragments.push(data);
        }
        this.dataMessage(cb);
      }
      /**
       * Decompresses data.
       *
       * @param {Buffer} data Compressed data
       * @param {Function} cb Callback
       * @private
       */
      decompress(data, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        perMessageDeflate.decompress(data, this._fin, (err, buf) => {
          if (err) return cb(err);
          if (buf.length) {
            this._messageLength += buf.length;
            if (this._messageLength > this._maxPayload && this._maxPayload > 0) {
              const error = this.createError(
                RangeError,
                "Max payload size exceeded",
                false,
                1009,
                "WS_ERR_UNSUPPORTED_MESSAGE_LENGTH"
              );
              cb(error);
              return;
            }
            this._fragments.push(buf);
          }
          this.dataMessage(cb);
          if (this._state === GET_INFO) this.startLoop(cb);
        });
      }
      /**
       * Handles a data message.
       *
       * @param {Function} cb Callback
       * @private
       */
      dataMessage(cb) {
        if (!this._fin) {
          this._state = GET_INFO;
          return;
        }
        const messageLength = this._messageLength;
        const fragments = this._fragments;
        this._totalPayloadLength = 0;
        this._messageLength = 0;
        this._fragmented = 0;
        this._numFragments = 0;
        this._fragments = [];
        if (this._opcode === 2) {
          let data;
          if (this._binaryType === "nodebuffer") {
            data = concat(fragments, messageLength);
          } else if (this._binaryType === "arraybuffer") {
            data = toArrayBuffer(concat(fragments, messageLength));
          } else if (this._binaryType === "blob") {
            data = new Blob(fragments);
          } else {
            data = fragments;
          }
          if (this._allowSynchronousEvents) {
            this.emit("message", data, true);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", data, true);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        } else {
          const buf = concat(fragments, messageLength);
          if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
            const error = this.createError(
              Error,
              "invalid UTF-8 sequence",
              true,
              1007,
              "WS_ERR_INVALID_UTF8"
            );
            cb(error);
            return;
          }
          if (this._state === INFLATING || this._allowSynchronousEvents) {
            this.emit("message", buf, false);
            this._state = GET_INFO;
          } else {
            this._state = DEFER_EVENT;
            setImmediate(() => {
              this.emit("message", buf, false);
              this._state = GET_INFO;
              this.startLoop(cb);
            });
          }
        }
      }
      /**
       * Handles a control message.
       *
       * @param {Buffer} data Data to handle
       * @return {(Error|RangeError|undefined)} A possible error
       * @private
       */
      controlMessage(data, cb) {
        if (this._opcode === 8) {
          if (data.length === 0) {
            this._loop = false;
            this.emit("conclude", 1005, EMPTY_BUFFER);
            this.end();
          } else {
            const code = data.readUInt16BE(0);
            if (!isValidStatusCode(code)) {
              const error = this.createError(
                RangeError,
                `invalid status code ${code}`,
                true,
                1002,
                "WS_ERR_INVALID_CLOSE_CODE"
              );
              cb(error);
              return;
            }
            const buf = new FastBuffer(
              data.buffer,
              data.byteOffset + 2,
              data.length - 2
            );
            if (!this._skipUTF8Validation && !isValidUTF8(buf)) {
              const error = this.createError(
                Error,
                "invalid UTF-8 sequence",
                true,
                1007,
                "WS_ERR_INVALID_UTF8"
              );
              cb(error);
              return;
            }
            this._loop = false;
            this.emit("conclude", code, buf);
            this.end();
          }
          this._state = GET_INFO;
          return;
        }
        if (this._allowSynchronousEvents) {
          this.emit(this._opcode === 9 ? "ping" : "pong", data);
          this._state = GET_INFO;
        } else {
          this._state = DEFER_EVENT;
          setImmediate(() => {
            this.emit(this._opcode === 9 ? "ping" : "pong", data);
            this._state = GET_INFO;
            this.startLoop(cb);
          });
        }
      }
      /**
       * Builds an error object.
       *
       * @param {function(new:Error|RangeError)} ErrorCtor The error constructor
       * @param {String} message The error message
       * @param {Boolean} prefix Specifies whether or not to add a default prefix to
       *     `message`
       * @param {Number} statusCode The status code
       * @param {String} errorCode The exposed error code
       * @return {(Error|RangeError)} The error
       * @private
       */
      createError(ErrorCtor, message, prefix, statusCode, errorCode) {
        this._loop = false;
        this._errored = true;
        const err = new ErrorCtor(
          prefix ? `Invalid WebSocket frame: ${message}` : message
        );
        Error.captureStackTrace(err, this.createError);
        err.code = errorCode;
        err[kStatusCode] = statusCode;
        return err;
      }
    };
    module.exports = Receiver2;
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/sender.js
var require_sender = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/sender.js"(exports, module) {
    "use strict";
    var { Duplex } = __require("stream");
    var { randomFillSync } = __require("crypto");
    var {
      types: { isUint8Array }
    } = __require("util");
    var PerMessageDeflate2 = require_permessage_deflate();
    var { EMPTY_BUFFER, kWebSocket, NOOP } = require_constants();
    var { isBlob, isValidStatusCode } = require_validation();
    var { mask: applyMask, toBuffer } = require_buffer_util();
    var kByteLength = /* @__PURE__ */ Symbol("kByteLength");
    var maskBuffer = Buffer.alloc(4);
    var RANDOM_POOL_SIZE = 8 * 1024;
    var randomPool;
    var randomPoolPointer = RANDOM_POOL_SIZE;
    var DEFAULT = 0;
    var DEFLATING = 1;
    var GET_BLOB_DATA = 2;
    var Sender2 = class _Sender {
      /**
       * Creates a Sender instance.
       *
       * @param {Duplex} socket The connection socket
       * @param {Object} [extensions] An object containing the negotiated extensions
       * @param {Function} [generateMask] The function used to generate the masking
       *     key
       */
      constructor(socket, extensions, generateMask) {
        this._extensions = extensions || {};
        if (generateMask) {
          this._generateMask = generateMask;
          this._maskBuffer = Buffer.alloc(4);
        }
        this._socket = socket;
        this._firstFragment = true;
        this._compress = false;
        this._bufferedBytes = 0;
        this._queue = [];
        this._state = DEFAULT;
        this.onerror = NOOP;
        this[kWebSocket] = void 0;
      }
      /**
       * Frames a piece of data according to the HyBi WebSocket protocol.
       *
       * @param {(Buffer|String)} data The data to frame
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @return {(Buffer|String)[]} The framed data
       * @public
       */
      static frame(data, options) {
        let mask;
        let merge = false;
        let offset = 2;
        let skipMasking = false;
        if (options.mask) {
          mask = options.maskBuffer || maskBuffer;
          if (options.generateMask) {
            options.generateMask(mask);
          } else {
            if (randomPoolPointer === RANDOM_POOL_SIZE) {
              if (randomPool === void 0) {
                randomPool = Buffer.alloc(RANDOM_POOL_SIZE);
              }
              randomFillSync(randomPool, 0, RANDOM_POOL_SIZE);
              randomPoolPointer = 0;
            }
            mask[0] = randomPool[randomPoolPointer++];
            mask[1] = randomPool[randomPoolPointer++];
            mask[2] = randomPool[randomPoolPointer++];
            mask[3] = randomPool[randomPoolPointer++];
          }
          skipMasking = (mask[0] | mask[1] | mask[2] | mask[3]) === 0;
          offset = 6;
        }
        let dataLength;
        if (typeof data === "string") {
          if ((!options.mask || skipMasking) && options[kByteLength] !== void 0) {
            dataLength = options[kByteLength];
          } else {
            data = Buffer.from(data);
            dataLength = data.length;
          }
        } else {
          dataLength = data.length;
          merge = options.mask && options.readOnly && !skipMasking;
        }
        let payloadLength = dataLength;
        if (dataLength >= 65536) {
          offset += 8;
          payloadLength = 127;
        } else if (dataLength > 125) {
          offset += 2;
          payloadLength = 126;
        }
        const target = Buffer.allocUnsafe(merge ? dataLength + offset : offset);
        target[0] = options.fin ? options.opcode | 128 : options.opcode;
        if (options.rsv1) target[0] |= 64;
        target[1] = payloadLength;
        if (payloadLength === 126) {
          target.writeUInt16BE(dataLength, 2);
        } else if (payloadLength === 127) {
          target[2] = target[3] = 0;
          target.writeUIntBE(dataLength, 4, 6);
        }
        if (!options.mask) {
          return dataLength ? [target, data] : [target];
        }
        target[1] |= 128;
        target[offset - 4] = mask[0];
        target[offset - 3] = mask[1];
        target[offset - 2] = mask[2];
        target[offset - 1] = mask[3];
        if (!dataLength) return [target];
        if (skipMasking) return [target, data];
        if (merge) {
          applyMask(data, mask, target, offset, dataLength);
          return [target];
        }
        applyMask(data, mask, data, 0, dataLength);
        return [target, data];
      }
      /**
       * Sends a close message to the other peer.
       *
       * @param {Number} [code] The status code component of the body
       * @param {(String|Buffer)} [data] The message component of the body
       * @param {Boolean} [mask=false] Specifies whether or not to mask the message
       * @param {Function} [cb] Callback
       * @public
       */
      close(code, data, mask, cb) {
        let buf;
        if (code === void 0) {
          buf = EMPTY_BUFFER;
        } else if (typeof code !== "number" || !isValidStatusCode(code)) {
          throw new TypeError("First argument must be a valid error code number");
        } else if (data === void 0 || !data.length) {
          buf = Buffer.allocUnsafe(2);
          buf.writeUInt16BE(code, 0);
        } else {
          const length = Buffer.byteLength(data);
          if (length > 123) {
            throw new RangeError("The message must not be greater than 123 bytes");
          }
          buf = Buffer.allocUnsafe(2 + length);
          buf.writeUInt16BE(code, 0);
          if (typeof data === "string") {
            buf.write(data, 2);
          } else if (isUint8Array(data)) {
            buf.set(data, 2);
          } else {
            throw new TypeError("Second argument must be a string or a Uint8Array");
          }
        }
        const options = {
          [kByteLength]: buf.length,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 8,
          readOnly: false,
          rsv1: false
        };
        if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, buf, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(buf, options), cb);
        }
      }
      /**
       * Sends a ping message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      ping(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 9,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a pong message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Boolean} [mask=false] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback
       * @public
       */
      pong(data, mask, cb) {
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (byteLength > 125) {
          throw new RangeError("The data size must not be greater than 125 bytes");
        }
        const options = {
          [kByteLength]: byteLength,
          fin: true,
          generateMask: this._generateMask,
          mask,
          maskBuffer: this._maskBuffer,
          opcode: 10,
          readOnly,
          rsv1: false
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, false, options, cb]);
          } else {
            this.getBlobData(data, false, options, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, false, options, cb]);
        } else {
          this.sendFrame(_Sender.frame(data, options), cb);
        }
      }
      /**
       * Sends a data message to the other peer.
       *
       * @param {*} data The message to send
       * @param {Object} options Options object
       * @param {Boolean} [options.binary=false] Specifies whether `data` is binary
       *     or text
       * @param {Boolean} [options.compress=false] Specifies whether or not to
       *     compress `data`
       * @param {Boolean} [options.fin=false] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Function} [cb] Callback
       * @public
       */
      send(data, options, cb) {
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        let opcode = options.binary ? 2 : 1;
        let rsv1 = options.compress;
        let byteLength;
        let readOnly;
        if (typeof data === "string") {
          byteLength = Buffer.byteLength(data);
          readOnly = false;
        } else if (isBlob(data)) {
          byteLength = data.size;
          readOnly = false;
        } else {
          data = toBuffer(data);
          byteLength = data.length;
          readOnly = toBuffer.readOnly;
        }
        if (this._firstFragment) {
          this._firstFragment = false;
          if (rsv1 && perMessageDeflate && perMessageDeflate.params[perMessageDeflate._isServer ? "server_no_context_takeover" : "client_no_context_takeover"]) {
            rsv1 = byteLength >= perMessageDeflate._threshold;
          }
          this._compress = rsv1;
        } else {
          rsv1 = false;
          opcode = 0;
        }
        if (options.fin) this._firstFragment = true;
        const opts = {
          [kByteLength]: byteLength,
          fin: options.fin,
          generateMask: this._generateMask,
          mask: options.mask,
          maskBuffer: this._maskBuffer,
          opcode,
          readOnly,
          rsv1
        };
        if (isBlob(data)) {
          if (this._state !== DEFAULT) {
            this.enqueue([this.getBlobData, data, this._compress, opts, cb]);
          } else {
            this.getBlobData(data, this._compress, opts, cb);
          }
        } else if (this._state !== DEFAULT) {
          this.enqueue([this.dispatch, data, this._compress, opts, cb]);
        } else {
          this.dispatch(data, this._compress, opts, cb);
        }
      }
      /**
       * Gets the contents of a blob as binary data.
       *
       * @param {Blob} blob The blob
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     the data
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      getBlobData(blob, compress, options, cb) {
        this._bufferedBytes += options[kByteLength];
        this._state = GET_BLOB_DATA;
        blob.arrayBuffer().then((arrayBuffer) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while the blob was being read"
            );
            process.nextTick(callCallbacks, this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          const data = toBuffer(arrayBuffer);
          if (!compress) {
            this._state = DEFAULT;
            this.sendFrame(_Sender.frame(data, options), cb);
            this.dequeue();
          } else {
            this.dispatch(data, compress, options, cb);
          }
        }).catch((err) => {
          process.nextTick(onError, this, err, cb);
        });
      }
      /**
       * Dispatches a message.
       *
       * @param {(Buffer|String)} data The message to send
       * @param {Boolean} [compress=false] Specifies whether or not to compress
       *     `data`
       * @param {Object} options Options object
       * @param {Boolean} [options.fin=false] Specifies whether or not to set the
       *     FIN bit
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Boolean} [options.mask=false] Specifies whether or not to mask
       *     `data`
       * @param {Buffer} [options.maskBuffer] The buffer used to store the masking
       *     key
       * @param {Number} options.opcode The opcode
       * @param {Boolean} [options.readOnly=false] Specifies whether `data` can be
       *     modified
       * @param {Boolean} [options.rsv1=false] Specifies whether or not to set the
       *     RSV1 bit
       * @param {Function} [cb] Callback
       * @private
       */
      dispatch(data, compress, options, cb) {
        if (!compress) {
          this.sendFrame(_Sender.frame(data, options), cb);
          return;
        }
        const perMessageDeflate = this._extensions[PerMessageDeflate2.extensionName];
        this._bufferedBytes += options[kByteLength];
        this._state = DEFLATING;
        perMessageDeflate.compress(data, options.fin, (_, buf) => {
          if (this._socket.destroyed) {
            const err = new Error(
              "The socket was closed while data was being compressed"
            );
            callCallbacks(this, err, cb);
            return;
          }
          this._bufferedBytes -= options[kByteLength];
          this._state = DEFAULT;
          options.readOnly = false;
          this.sendFrame(_Sender.frame(buf, options), cb);
          this.dequeue();
        });
      }
      /**
       * Executes queued send operations.
       *
       * @private
       */
      dequeue() {
        while (this._state === DEFAULT && this._queue.length) {
          const params = this._queue.shift();
          this._bufferedBytes -= params[3][kByteLength];
          Reflect.apply(params[0], this, params.slice(1));
        }
      }
      /**
       * Enqueues a send operation.
       *
       * @param {Array} params Send operation parameters.
       * @private
       */
      enqueue(params) {
        this._bufferedBytes += params[3][kByteLength];
        this._queue.push(params);
      }
      /**
       * Sends a frame.
       *
       * @param {(Buffer | String)[]} list The frame to send
       * @param {Function} [cb] Callback
       * @private
       */
      sendFrame(list, cb) {
        if (list.length === 2) {
          this._socket.cork();
          this._socket.write(list[0]);
          this._socket.write(list[1], cb);
          this._socket.uncork();
        } else {
          this._socket.write(list[0], cb);
        }
      }
    };
    module.exports = Sender2;
    function callCallbacks(sender, err, cb) {
      if (typeof cb === "function") cb(err);
      for (let i = 0; i < sender._queue.length; i++) {
        const params = sender._queue[i];
        const callback = params[params.length - 1];
        if (typeof callback === "function") callback(err);
      }
    }
    function onError(sender, err, cb) {
      callCallbacks(sender, err, cb);
      sender.onerror(err);
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/event-target.js
var require_event_target = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/event-target.js"(exports, module) {
    "use strict";
    var { kForOnEventAttribute, kListener } = require_constants();
    var kCode = /* @__PURE__ */ Symbol("kCode");
    var kData = /* @__PURE__ */ Symbol("kData");
    var kError = /* @__PURE__ */ Symbol("kError");
    var kMessage = /* @__PURE__ */ Symbol("kMessage");
    var kReason = /* @__PURE__ */ Symbol("kReason");
    var kTarget = /* @__PURE__ */ Symbol("kTarget");
    var kType = /* @__PURE__ */ Symbol("kType");
    var kWasClean = /* @__PURE__ */ Symbol("kWasClean");
    var Event = class {
      /**
       * Create a new `Event`.
       *
       * @param {String} type The name of the event
       * @throws {TypeError} If the `type` argument is not specified
       */
      constructor(type) {
        this[kTarget] = null;
        this[kType] = type;
      }
      /**
       * @type {*}
       */
      get target() {
        return this[kTarget];
      }
      /**
       * @type {String}
       */
      get type() {
        return this[kType];
      }
    };
    Object.defineProperty(Event.prototype, "target", { enumerable: true });
    Object.defineProperty(Event.prototype, "type", { enumerable: true });
    var CloseEvent = class extends Event {
      /**
       * Create a new `CloseEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {Number} [options.code=0] The status code explaining why the
       *     connection was closed
       * @param {String} [options.reason=''] A human-readable string explaining why
       *     the connection was closed
       * @param {Boolean} [options.wasClean=false] Indicates whether or not the
       *     connection was cleanly closed
       */
      constructor(type, options = {}) {
        super(type);
        this[kCode] = options.code === void 0 ? 0 : options.code;
        this[kReason] = options.reason === void 0 ? "" : options.reason;
        this[kWasClean] = options.wasClean === void 0 ? false : options.wasClean;
      }
      /**
       * @type {Number}
       */
      get code() {
        return this[kCode];
      }
      /**
       * @type {String}
       */
      get reason() {
        return this[kReason];
      }
      /**
       * @type {Boolean}
       */
      get wasClean() {
        return this[kWasClean];
      }
    };
    Object.defineProperty(CloseEvent.prototype, "code", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "reason", { enumerable: true });
    Object.defineProperty(CloseEvent.prototype, "wasClean", { enumerable: true });
    var ErrorEvent = class extends Event {
      /**
       * Create a new `ErrorEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.error=null] The error that generated this event
       * @param {String} [options.message=''] The error message
       */
      constructor(type, options = {}) {
        super(type);
        this[kError] = options.error === void 0 ? null : options.error;
        this[kMessage] = options.message === void 0 ? "" : options.message;
      }
      /**
       * @type {*}
       */
      get error() {
        return this[kError];
      }
      /**
       * @type {String}
       */
      get message() {
        return this[kMessage];
      }
    };
    Object.defineProperty(ErrorEvent.prototype, "error", { enumerable: true });
    Object.defineProperty(ErrorEvent.prototype, "message", { enumerable: true });
    var MessageEvent = class extends Event {
      /**
       * Create a new `MessageEvent`.
       *
       * @param {String} type The name of the event
       * @param {Object} [options] A dictionary object that allows for setting
       *     attributes via object members of the same name
       * @param {*} [options.data=null] The message content
       */
      constructor(type, options = {}) {
        super(type);
        this[kData] = options.data === void 0 ? null : options.data;
      }
      /**
       * @type {*}
       */
      get data() {
        return this[kData];
      }
    };
    Object.defineProperty(MessageEvent.prototype, "data", { enumerable: true });
    var EventTarget = {
      /**
       * Register an event listener.
       *
       * @param {String} type A string representing the event type to listen for
       * @param {(Function|Object)} handler The listener to add
       * @param {Object} [options] An options object specifies characteristics about
       *     the event listener
       * @param {Boolean} [options.once=false] A `Boolean` indicating that the
       *     listener should be invoked at most once after being added. If `true`,
       *     the listener would be automatically removed when invoked.
       * @public
       */
      addEventListener(type, handler, options = {}) {
        for (const listener of this.listeners(type)) {
          if (!options[kForOnEventAttribute] && listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            return;
          }
        }
        let wrapper;
        if (type === "message") {
          wrapper = function onMessage(data, isBinary) {
            const event = new MessageEvent("message", {
              data: isBinary ? data : data.toString()
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "close") {
          wrapper = function onClose(code, message) {
            const event = new CloseEvent("close", {
              code,
              reason: message.toString(),
              wasClean: this._closeFrameReceived && this._closeFrameSent
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "error") {
          wrapper = function onError(error) {
            const event = new ErrorEvent("error", {
              error,
              message: error.message
            });
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else if (type === "open") {
          wrapper = function onOpen() {
            const event = new Event("open");
            event[kTarget] = this;
            callListener(handler, this, event);
          };
        } else {
          return;
        }
        wrapper[kForOnEventAttribute] = !!options[kForOnEventAttribute];
        wrapper[kListener] = handler;
        if (options.once) {
          this.once(type, wrapper);
        } else {
          this.on(type, wrapper);
        }
      },
      /**
       * Remove an event listener.
       *
       * @param {String} type A string representing the event type to remove
       * @param {(Function|Object)} handler The listener to remove
       * @public
       */
      removeEventListener(type, handler) {
        for (const listener of this.listeners(type)) {
          if (listener[kListener] === handler && !listener[kForOnEventAttribute]) {
            this.removeListener(type, listener);
            break;
          }
        }
      }
    };
    module.exports = {
      CloseEvent,
      ErrorEvent,
      Event,
      EventTarget,
      MessageEvent
    };
    function callListener(listener, thisArg, event) {
      if (typeof listener === "object" && listener.handleEvent) {
        listener.handleEvent.call(listener, event);
      } else {
        listener.call(thisArg, event);
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/extension.js
var require_extension = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/extension.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function push(dest, name, elem) {
      if (dest[name] === void 0) dest[name] = [elem];
      else dest[name].push(elem);
    }
    function parse(header) {
      const offers = /* @__PURE__ */ Object.create(null);
      let params = /* @__PURE__ */ Object.create(null);
      let mustUnescape = false;
      let isEscaping = false;
      let inQuotes = false;
      let extensionName;
      let paramName;
      let start = -1;
      let code = -1;
      let end = -1;
      let i = 0;
      for (; i < header.length; i++) {
        code = header.charCodeAt(i);
        if (extensionName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (i !== 0 && (code === 32 || code === 9)) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            const name = header.slice(start, end);
            if (code === 44) {
              push(offers, name, params);
              params = /* @__PURE__ */ Object.create(null);
            } else {
              extensionName = name;
            }
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else if (paramName === void 0) {
          if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (code === 32 || code === 9) {
            if (end === -1 && start !== -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            push(params, header.slice(start, end), true);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            start = end = -1;
          } else if (code === 61 && start !== -1 && end === -1) {
            paramName = header.slice(start, i);
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        } else {
          if (isEscaping) {
            if (tokenChars[code] !== 1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (start === -1) start = i;
            else if (!mustUnescape) mustUnescape = true;
            isEscaping = false;
          } else if (inQuotes) {
            if (tokenChars[code] === 1) {
              if (start === -1) start = i;
            } else if (code === 34 && start !== -1) {
              inQuotes = false;
              end = i;
            } else if (code === 92) {
              isEscaping = true;
            } else {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
          } else if (code === 34 && header.charCodeAt(i - 1) === 61) {
            inQuotes = true;
          } else if (end === -1 && tokenChars[code] === 1) {
            if (start === -1) start = i;
          } else if (start !== -1 && (code === 32 || code === 9)) {
            if (end === -1) end = i;
          } else if (code === 59 || code === 44) {
            if (start === -1) {
              throw new SyntaxError(`Unexpected character at index ${i}`);
            }
            if (end === -1) end = i;
            let value = header.slice(start, end);
            if (mustUnescape) {
              value = value.replace(/\\/g, "");
              mustUnescape = false;
            }
            push(params, paramName, value);
            if (code === 44) {
              push(offers, extensionName, params);
              params = /* @__PURE__ */ Object.create(null);
              extensionName = void 0;
            }
            paramName = void 0;
            start = end = -1;
          } else {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
        }
      }
      if (start === -1 || inQuotes || code === 32 || code === 9) {
        throw new SyntaxError("Unexpected end of input");
      }
      if (end === -1) end = i;
      const token = header.slice(start, end);
      if (extensionName === void 0) {
        push(offers, token, params);
      } else {
        if (paramName === void 0) {
          push(params, token, true);
        } else if (mustUnescape) {
          push(params, paramName, token.replace(/\\/g, ""));
        } else {
          push(params, paramName, token);
        }
        push(offers, extensionName, params);
      }
      return offers;
    }
    function format(extensions) {
      return Object.keys(extensions).map((extension2) => {
        let configurations = extensions[extension2];
        if (!Array.isArray(configurations)) configurations = [configurations];
        return configurations.map((params) => {
          return [extension2].concat(
            Object.keys(params).map((k) => {
              let values = params[k];
              if (!Array.isArray(values)) values = [values];
              return values.map((v) => v === true ? k : `${k}=${v}`).join("; ");
            })
          ).join("; ");
        }).join(", ");
      }).join(", ");
    }
    module.exports = { format, parse };
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/websocket.js
var require_websocket = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/websocket.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var https = __require("https");
    var http = __require("http");
    var net = __require("net");
    var querystring = __require("querystring");
    var tls = __require("tls");
    var { randomBytes: randomBytes2, createHash: createHash2 } = __require("crypto");
    var { Duplex, Readable } = __require("stream");
    var { URL: URL2 } = __require("url");
    var PerMessageDeflate2 = require_permessage_deflate();
    var Receiver2 = require_receiver();
    var Sender2 = require_sender();
    var { isBlob } = require_validation();
    var {
      BINARY_TYPES,
      CLOSE_TIMEOUT,
      EMPTY_BUFFER,
      GUID,
      kForOnEventAttribute,
      kListener,
      kStatusCode,
      kWebSocket,
      NOOP
    } = require_constants();
    var {
      EventTarget: { addEventListener, removeEventListener }
    } = require_event_target();
    var { format, parse } = require_extension();
    var { toBuffer } = require_buffer_util();
    var kAborted = /* @__PURE__ */ Symbol("kAborted");
    var protocolVersions = [8, 13];
    var readyStates = ["CONNECTING", "OPEN", "CLOSING", "CLOSED"];
    var subprotocolRegex = /^[!#$%&'*+\-.0-9A-Z^_`|a-z~]+$/;
    var WebSocket2 = class _WebSocket extends EventEmitter {
      /**
       * Create a new `WebSocket`.
       *
       * @param {(String|URL)} address The URL to which to connect
       * @param {(String|String[])} [protocols] The subprotocols
       * @param {Object} [options] Connection options
       */
      constructor(address, protocols, options) {
        super();
        this._binaryType = BINARY_TYPES[0];
        this._closeCode = 1006;
        this._closeFrameReceived = false;
        this._closeFrameSent = false;
        this._closeMessage = EMPTY_BUFFER;
        this._closeTimer = null;
        this._errorEmitted = false;
        this._extensions = {};
        this._paused = false;
        this._protocol = "";
        this._readyState = _WebSocket.CONNECTING;
        this._receiver = null;
        this._sender = null;
        this._socket = null;
        if (address !== null) {
          this._bufferedAmount = 0;
          this._isServer = false;
          this._redirects = 0;
          if (protocols === void 0) {
            if (!options || options.protocols === void 0) {
              protocols = [];
            } else if (Array.isArray(options.protocols)) {
              protocols = options.protocols;
            } else {
              protocols = [options.protocols];
            }
          } else if (!Array.isArray(protocols)) {
            if (typeof protocols === "object" && protocols !== null) {
              options = protocols;
              if (options.protocols === void 0) {
                protocols = [];
              } else if (Array.isArray(options.protocols)) {
                protocols = options.protocols;
              } else {
                protocols = [options.protocols];
              }
            } else {
              protocols = [protocols];
            }
          }
          options = initAsClient(this, address, protocols, options);
        } else {
          this._isServer = true;
        }
        if (options.autoPong) {
          this._autoPong = true;
          this._autoPongComplete = () => autoPongComplete(this);
          this._pendingAutoPongs = 0;
          this._maxPendingAutoPongs = options.maxPendingAutoPongs | 0;
        }
        this._closeTimeout = options.closeTimeout;
      }
      /**
       * For historical reasons, the custom "nodebuffer" type is used by the default
       * instead of "blob".
       *
       * @type {String}
       */
      get binaryType() {
        return this._binaryType;
      }
      set binaryType(type) {
        if (!BINARY_TYPES.includes(type)) return;
        this._binaryType = type;
        if (this._receiver) this._receiver._binaryType = type;
      }
      /**
       * @type {Number}
       */
      get bufferedAmount() {
        if (!this._socket) return this._bufferedAmount;
        return this._socket._writableState.length + this._sender._bufferedBytes;
      }
      /**
       * @type {String}
       */
      get extensions() {
        return Object.keys(this._extensions).join();
      }
      /**
       * @type {Boolean}
       */
      get isPaused() {
        return this._paused;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onclose() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onerror() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onopen() {
        return null;
      }
      /**
       * @type {Function}
       */
      /* istanbul ignore next */
      get onmessage() {
        return null;
      }
      /**
       * @type {String}
       */
      get protocol() {
        return this._protocol;
      }
      /**
       * @type {Number}
       */
      get readyState() {
        return this._readyState;
      }
      /**
       * @type {String}
       */
      get url() {
        return this._url;
      }
      /**
       * Set up the socket and the internal resources.
       *
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Object} options Options object
       * @param {Boolean} [options.allowSynchronousEvents=false] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Function} [options.generateMask] The function used to generate the
       *     masking key
       * @param {Number} [options.maxBufferedChunks=0] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=0] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=0] The maximum allowed message size
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @private
       */
      setSocket(socket, head, options) {
        const receiver = new Receiver2({
          allowSynchronousEvents: options.allowSynchronousEvents,
          binaryType: this.binaryType,
          extensions: this._extensions,
          isServer: this._isServer,
          maxBufferedChunks: options.maxBufferedChunks,
          maxFragments: options.maxFragments,
          maxPayload: options.maxPayload,
          skipUTF8Validation: options.skipUTF8Validation
        });
        const sender = new Sender2(socket, this._extensions, options.generateMask);
        this._receiver = receiver;
        this._sender = sender;
        this._socket = socket;
        receiver[kWebSocket] = this;
        sender[kWebSocket] = this;
        socket[kWebSocket] = this;
        receiver.on("conclude", receiverOnConclude);
        receiver.on("drain", receiverOnDrain);
        receiver.on("error", receiverOnError);
        receiver.on("message", receiverOnMessage);
        receiver.on("ping", receiverOnPing);
        receiver.on("pong", receiverOnPong);
        sender.onerror = senderOnError;
        if (socket.setTimeout) socket.setTimeout(0);
        if (socket.setNoDelay) socket.setNoDelay();
        if (head.length > 0) socket.unshift(head);
        socket.on("close", socketOnClose);
        socket.on("data", socketOnData);
        socket.on("end", socketOnEnd);
        socket.on("error", socketOnError);
        this._readyState = _WebSocket.OPEN;
        this.emit("open");
      }
      /**
       * Emit the `'close'` event.
       *
       * @private
       */
      emitClose() {
        if (!this._socket) {
          this._readyState = _WebSocket.CLOSED;
          this.emit("close", this._closeCode, this._closeMessage);
          return;
        }
        if (this._extensions[PerMessageDeflate2.extensionName]) {
          this._extensions[PerMessageDeflate2.extensionName].cleanup();
        }
        this._receiver.removeAllListeners();
        this._readyState = _WebSocket.CLOSED;
        this.emit("close", this._closeCode, this._closeMessage);
      }
      /**
       * Start a closing handshake.
       *
       *          +----------+   +-----------+   +----------+
       *     - - -|ws.close()|-->|close frame|-->|ws.close()|- - -
       *    |     +----------+   +-----------+   +----------+     |
       *          +----------+   +-----------+         |
       * CLOSING  |ws.close()|<--|close frame|<--+-----+       CLOSING
       *          +----------+   +-----------+   |
       *    |           |                        |   +---+        |
       *                +------------------------+-->|fin| - - - -
       *    |         +---+                      |   +---+
       *     - - - - -|fin|<---------------------+
       *              +---+
       *
       * @param {Number} [code] Status code explaining why the connection is closing
       * @param {(String|Buffer)} [data] The reason why the connection is
       *     closing
       * @public
       */
      close(code, data) {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this.readyState === _WebSocket.CLOSING) {
          if (this._closeFrameSent && (this._closeFrameReceived || this._receiver._writableState.errorEmitted)) {
            this._socket.end();
          }
          return;
        }
        this._sender.close(code, data, !this._isServer, (err) => {
          if (err) return;
          this._closeFrameSent = true;
          if (this._closeFrameReceived || this._receiver._writableState.errorEmitted) {
            this._socket.end();
          }
        });
        this._readyState = _WebSocket.CLOSING;
        setCloseTimer(this);
      }
      /**
       * Pause the socket.
       *
       * @public
       */
      pause() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = true;
        this._socket.pause();
      }
      /**
       * Send a ping.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the ping is sent
       * @public
       */
      ping(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.ping(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Send a pong.
       *
       * @param {*} [data] The data to send
       * @param {Boolean} [mask] Indicates whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when the pong is sent
       * @public
       */
      pong(data, mask, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof data === "function") {
          cb = data;
          data = mask = void 0;
        } else if (typeof mask === "function") {
          cb = mask;
          mask = void 0;
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        if (mask === void 0) mask = !this._isServer;
        this._sender.pong(data || EMPTY_BUFFER, mask, cb);
      }
      /**
       * Resume the socket.
       *
       * @public
       */
      resume() {
        if (this.readyState === _WebSocket.CONNECTING || this.readyState === _WebSocket.CLOSED) {
          return;
        }
        this._paused = false;
        if (!this._receiver._writableState.needDrain) this._socket.resume();
      }
      /**
       * Send a data message.
       *
       * @param {*} data The message to send
       * @param {Object} [options] Options object
       * @param {Boolean} [options.binary] Specifies whether `data` is binary or
       *     text
       * @param {Boolean} [options.compress] Specifies whether or not to compress
       *     `data`
       * @param {Boolean} [options.fin=true] Specifies whether the fragment is the
       *     last one
       * @param {Boolean} [options.mask] Specifies whether or not to mask `data`
       * @param {Function} [cb] Callback which is executed when data is written out
       * @public
       */
      send(data, options, cb) {
        if (this.readyState === _WebSocket.CONNECTING) {
          throw new Error("WebSocket is not open: readyState 0 (CONNECTING)");
        }
        if (typeof options === "function") {
          cb = options;
          options = {};
        }
        if (typeof data === "number") data = data.toString();
        if (this.readyState !== _WebSocket.OPEN) {
          sendAfterClose(this, data, cb);
          return;
        }
        const opts = {
          binary: typeof data !== "string",
          mask: !this._isServer,
          compress: true,
          fin: true,
          ...options
        };
        if (!this._extensions[PerMessageDeflate2.extensionName]) {
          opts.compress = false;
        }
        this._sender.send(data || EMPTY_BUFFER, opts, cb);
      }
      /**
       * Forcibly close the connection.
       *
       * @public
       */
      terminate() {
        if (this.readyState === _WebSocket.CLOSED) return;
        if (this.readyState === _WebSocket.CONNECTING) {
          const msg = "WebSocket was closed before the connection was established";
          abortHandshake(this, this._req, msg);
          return;
        }
        if (this._socket) {
          this._readyState = _WebSocket.CLOSING;
          this._socket.destroy();
        }
      }
    };
    Object.defineProperty(WebSocket2, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2.prototype, "CONNECTING", {
      enumerable: true,
      value: readyStates.indexOf("CONNECTING")
    });
    Object.defineProperty(WebSocket2, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2.prototype, "OPEN", {
      enumerable: true,
      value: readyStates.indexOf("OPEN")
    });
    Object.defineProperty(WebSocket2, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSING", {
      enumerable: true,
      value: readyStates.indexOf("CLOSING")
    });
    Object.defineProperty(WebSocket2, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    Object.defineProperty(WebSocket2.prototype, "CLOSED", {
      enumerable: true,
      value: readyStates.indexOf("CLOSED")
    });
    [
      "binaryType",
      "bufferedAmount",
      "extensions",
      "isPaused",
      "protocol",
      "readyState",
      "url"
    ].forEach((property) => {
      Object.defineProperty(WebSocket2.prototype, property, { enumerable: true });
    });
    ["open", "error", "close", "message"].forEach((method) => {
      Object.defineProperty(WebSocket2.prototype, `on${method}`, {
        enumerable: true,
        get() {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) return listener[kListener];
          }
          return null;
        },
        set(handler) {
          for (const listener of this.listeners(method)) {
            if (listener[kForOnEventAttribute]) {
              this.removeListener(method, listener);
              break;
            }
          }
          if (typeof handler !== "function") return;
          this.addEventListener(method, handler, {
            [kForOnEventAttribute]: true
          });
        }
      });
    });
    WebSocket2.prototype.addEventListener = addEventListener;
    WebSocket2.prototype.removeEventListener = removeEventListener;
    module.exports = WebSocket2;
    function initAsClient(websocket, address, protocols, options) {
      const opts = {
        allowSynchronousEvents: true,
        autoPong: true,
        closeTimeout: CLOSE_TIMEOUT,
        protocolVersion: protocolVersions[1],
        maxBufferedChunks: 256 * 1024,
        maxFragments: 16 * 1024,
        maxPayload: 100 * 1024 * 1024,
        maxPendingAutoPongs: 60,
        skipUTF8Validation: false,
        perMessageDeflate: true,
        followRedirects: false,
        maxRedirects: 10,
        ...options,
        socketPath: void 0,
        hostname: void 0,
        protocol: void 0,
        protocols: void 0,
        timeout: void 0,
        method: "GET",
        host: void 0,
        path: void 0,
        port: void 0
      };
      if (!protocolVersions.includes(opts.protocolVersion)) {
        throw new RangeError(
          `Unsupported protocol version: ${opts.protocolVersion} (supported versions: ${protocolVersions.join(", ")})`
        );
      }
      let parsedUrl;
      if (address instanceof URL2) {
        parsedUrl = address;
      } else {
        try {
          parsedUrl = new URL2(address);
        } catch {
          throw new SyntaxError(`Invalid URL: ${address}`);
        }
      }
      if (parsedUrl.protocol === "http:" || parsedUrl.protocol === "https:") {
        parsedUrl = new URL2(parsedUrl);
        parsedUrl.protocol = parsedUrl.protocol === "http:" ? "ws:" : "wss:";
      }
      websocket._url = parsedUrl.href;
      const isSecure = parsedUrl.protocol === "wss:";
      const isIpcUrl = parsedUrl.protocol === "ws+unix:";
      let invalidUrlMessage;
      if (parsedUrl.protocol !== "ws:" && !isSecure && !isIpcUrl) {
        invalidUrlMessage = `The URL's protocol must be one of "ws:", "wss:", "http:", "https:", or "ws+unix:"`;
      } else if (isIpcUrl && !parsedUrl.pathname) {
        invalidUrlMessage = "The URL's pathname is empty";
      } else if (parsedUrl.hash) {
        invalidUrlMessage = "The URL contains a fragment identifier";
      }
      if (invalidUrlMessage) {
        const err = new SyntaxError(invalidUrlMessage);
        if (websocket._redirects === 0) {
          throw err;
        } else {
          emitErrorAndClose(websocket, err);
          return;
        }
      }
      const defaultPort = isSecure ? 443 : 80;
      const key = randomBytes2(16).toString("base64");
      const request = isSecure ? https.request : http.request;
      const protocolSet = /* @__PURE__ */ new Set();
      let perMessageDeflate;
      opts.createConnection = opts.createConnection || (isSecure ? tlsConnect : netConnect);
      opts.defaultPort = opts.defaultPort || defaultPort;
      opts.port = parsedUrl.port || defaultPort;
      opts.host = parsedUrl.hostname.startsWith("[") ? parsedUrl.hostname.slice(1, -1) : parsedUrl.hostname;
      opts.headers = {
        ...opts.headers,
        "Sec-WebSocket-Version": opts.protocolVersion,
        "Sec-WebSocket-Key": key,
        Connection: "Upgrade",
        Upgrade: "websocket"
      };
      opts.path = parsedUrl.pathname + parsedUrl.search;
      opts.timeout = opts.handshakeTimeout;
      if (opts.perMessageDeflate) {
        perMessageDeflate = new PerMessageDeflate2({
          ...opts.perMessageDeflate,
          isServer: false,
          maxPayload: opts.maxPayload
        });
        opts.headers["Sec-WebSocket-Extensions"] = format({
          [PerMessageDeflate2.extensionName]: perMessageDeflate.offer()
        });
      }
      if (protocols.length) {
        for (const protocol of protocols) {
          if (typeof protocol !== "string" || !subprotocolRegex.test(protocol) || protocolSet.has(protocol)) {
            throw new SyntaxError(
              "An invalid or duplicated subprotocol was specified"
            );
          }
          protocolSet.add(protocol);
        }
        opts.headers["Sec-WebSocket-Protocol"] = protocols.join(",");
      }
      if (opts.origin) {
        if (opts.protocolVersion < 13) {
          opts.headers["Sec-WebSocket-Origin"] = opts.origin;
        } else {
          opts.headers.Origin = opts.origin;
        }
      }
      if (parsedUrl.username || parsedUrl.password) {
        const username = querystring.unescape(parsedUrl.username);
        const password = querystring.unescape(parsedUrl.password);
        opts.auth = `${username}:${password}`;
      }
      if (isIpcUrl) {
        const i = opts.path.indexOf(":");
        if (i === -1) {
          opts.socketPath = opts.path;
          opts.path = "";
        } else {
          opts.socketPath = opts.path.slice(0, i);
          opts.path = opts.path.slice(i + 1);
        }
      }
      let req;
      if (opts.followRedirects) {
        if (websocket._redirects === 0) {
          websocket._originalIpc = isIpcUrl;
          websocket._originalSecure = isSecure;
          websocket._originalHostOrSocketPath = isIpcUrl ? opts.socketPath : parsedUrl.host;
          const headers = options && options.headers;
          options = { ...options, headers: {} };
          if (headers) {
            for (const [key2, value] of Object.entries(headers)) {
              options.headers[key2.toLowerCase()] = value;
            }
          }
        } else if (websocket.listenerCount("redirect") === 0) {
          const isSameHost = isIpcUrl ? websocket._originalIpc ? opts.socketPath === websocket._originalHostOrSocketPath : false : websocket._originalIpc ? false : parsedUrl.host === websocket._originalHostOrSocketPath;
          if (!isSameHost || websocket._originalSecure && !isSecure) {
            delete opts.headers.authorization;
            delete opts.headers.cookie;
            if (!isSameHost) delete opts.headers.host;
            opts.auth = void 0;
          }
        }
        if (opts.auth && !options.headers.authorization) {
          options.headers.authorization = "Basic " + Buffer.from(opts.auth).toString("base64");
        }
        try {
          req = websocket._req = request(opts);
        } catch (err) {
          if (websocket._redirects === 0) throw err;
          emitErrorAndClose(websocket, err);
          return;
        }
        if (websocket._redirects) {
          websocket.emit("redirect", websocket.url, req);
        }
      } else {
        req = websocket._req = request(opts);
      }
      if (opts.timeout) {
        req.on("timeout", () => {
          abortHandshake(websocket, req, "Opening handshake has timed out");
        });
      }
      req.on("error", (err) => {
        if (req === null || req[kAborted]) return;
        req = websocket._req = null;
        emitErrorAndClose(websocket, err);
      });
      req.on("response", (res) => {
        const location = res.headers.location;
        const statusCode = res.statusCode;
        if (location && opts.followRedirects && statusCode >= 300 && statusCode < 400) {
          if (++websocket._redirects > opts.maxRedirects) {
            abortHandshake(websocket, req, "Maximum redirects exceeded");
            return;
          }
          req.abort();
          let addr;
          try {
            addr = new URL2(location, address);
          } catch (e) {
            const err = new SyntaxError(`Invalid URL: ${location}`);
            emitErrorAndClose(websocket, err);
            return;
          }
          initAsClient(websocket, addr, protocols, options);
        } else if (!websocket.emit("unexpected-response", req, res)) {
          abortHandshake(
            websocket,
            req,
            `Unexpected server response: ${res.statusCode}`
          );
        }
      });
      req.on("upgrade", (res, socket, head) => {
        websocket.emit("upgrade", res);
        if (websocket.readyState !== WebSocket2.CONNECTING) return;
        req = websocket._req = null;
        const upgrade = res.headers.upgrade;
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          abortHandshake(websocket, socket, "Invalid Upgrade header");
          return;
        }
        const digest = createHash2("sha1").update(key + GUID).digest("base64");
        if (res.headers["sec-websocket-accept"] !== digest) {
          abortHandshake(websocket, socket, "Invalid Sec-WebSocket-Accept header");
          return;
        }
        const serverProt = res.headers["sec-websocket-protocol"];
        let protError;
        if (serverProt !== void 0) {
          if (!protocolSet.size) {
            protError = "Server sent a subprotocol but none was requested";
          } else if (!protocolSet.has(serverProt)) {
            protError = "Server sent an invalid subprotocol";
          }
        } else if (protocolSet.size) {
          protError = "Server sent no subprotocol";
        }
        if (protError) {
          abortHandshake(websocket, socket, protError);
          return;
        }
        if (serverProt) websocket._protocol = serverProt;
        const secWebSocketExtensions = res.headers["sec-websocket-extensions"];
        if (secWebSocketExtensions !== void 0) {
          if (!perMessageDeflate) {
            const message = "Server sent a Sec-WebSocket-Extensions header but no extension was requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          let extensions;
          try {
            extensions = parse(secWebSocketExtensions);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          const extensionNames = Object.keys(extensions);
          if (extensionNames.length !== 1 || extensionNames[0] !== PerMessageDeflate2.extensionName) {
            const message = "Server indicated an extension that was not requested";
            abortHandshake(websocket, socket, message);
            return;
          }
          try {
            perMessageDeflate.accept(extensions[PerMessageDeflate2.extensionName]);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Extensions header";
            abortHandshake(websocket, socket, message);
            return;
          }
          websocket._extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
        }
        websocket.setSocket(socket, head, {
          allowSynchronousEvents: opts.allowSynchronousEvents,
          generateMask: opts.generateMask,
          maxBufferedChunks: opts.maxBufferedChunks,
          maxFragments: opts.maxFragments,
          maxPayload: opts.maxPayload,
          skipUTF8Validation: opts.skipUTF8Validation
        });
      });
      if (opts.finishRequest) {
        opts.finishRequest(req, websocket);
      } else {
        req.end();
      }
      return opts;
    }
    function emitErrorAndClose(websocket, err) {
      websocket._readyState = WebSocket2.CLOSING;
      websocket._errorEmitted = true;
      websocket.emit("error", err);
      websocket.emitClose();
    }
    function netConnect(options) {
      options.path = options.socketPath;
      return net.connect(options);
    }
    function tlsConnect(options) {
      options.path = void 0;
      if (!options.servername && options.servername !== "") {
        options.servername = net.isIP(options.host) ? "" : options.host;
      }
      return tls.connect(options);
    }
    function abortHandshake(websocket, stream, message) {
      websocket._readyState = WebSocket2.CLOSING;
      const err = new Error(message);
      Error.captureStackTrace(err, abortHandshake);
      if (stream.setHeader) {
        stream[kAborted] = true;
        stream.abort();
        if (stream.socket && !stream.socket.destroyed) {
          stream.socket.destroy();
        }
        process.nextTick(emitErrorAndClose, websocket, err);
      } else {
        stream.destroy(err);
        stream.once("error", websocket.emit.bind(websocket, "error"));
        stream.once("close", websocket.emitClose.bind(websocket));
      }
    }
    function sendAfterClose(websocket, data, cb) {
      if (data) {
        const length = isBlob(data) ? data.size : toBuffer(data).length;
        if (websocket._socket) websocket._sender._bufferedBytes += length;
        else websocket._bufferedAmount += length;
      }
      if (cb) {
        const err = new Error(
          `WebSocket is not open: readyState ${websocket.readyState} (${readyStates[websocket.readyState]})`
        );
        process.nextTick(cb, err);
      }
    }
    function receiverOnConclude(code, reason) {
      const websocket = this[kWebSocket];
      websocket._closeFrameReceived = true;
      websocket._closeCode = code;
      if (reason.length === 0) {
        websocket._closeMessage = EMPTY_BUFFER;
      } else {
        websocket._closeMessage = Buffer.allocUnsafeSlow(reason.length);
        websocket._closeMessage.set(reason);
      }
      if (websocket._socket[kWebSocket] === void 0) return;
      websocket._socket.removeListener("data", socketOnData);
      process.nextTick(resume, websocket._socket);
      if (code === 1005) websocket.close();
      else websocket.close(code, reason);
    }
    function receiverOnDrain() {
      const websocket = this[kWebSocket];
      if (!websocket.isPaused) websocket._socket.resume();
    }
    function receiverOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket._socket[kWebSocket] !== void 0) {
        websocket._socket.removeListener("data", socketOnData);
        process.nextTick(resume, websocket._socket);
        websocket.close(err[kStatusCode]);
      }
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function receiverOnFinish() {
      this[kWebSocket].emitClose();
    }
    function receiverOnMessage(data, isBinary) {
      this[kWebSocket].emit("message", data, isBinary);
    }
    function receiverOnPing(data) {
      const websocket = this[kWebSocket];
      if (websocket._autoPong && websocket.readyState === WebSocket2.OPEN) {
        if (websocket._maxPendingAutoPongs > 0 && websocket._pendingAutoPongs >= websocket._maxPendingAutoPongs) {
          websocket.terminate();
        } else {
          websocket._pendingAutoPongs++;
          websocket.pong(data, !this._isServer, websocket._autoPongComplete);
        }
      }
      websocket.emit("ping", data);
    }
    function autoPongComplete(websocket) {
      websocket._pendingAutoPongs--;
    }
    function receiverOnPong(data) {
      this[kWebSocket].emit("pong", data);
    }
    function resume(stream) {
      stream.resume();
    }
    function senderOnError(err) {
      const websocket = this[kWebSocket];
      if (websocket.readyState === WebSocket2.CLOSED) return;
      if (websocket.readyState === WebSocket2.OPEN) {
        websocket._readyState = WebSocket2.CLOSING;
        setCloseTimer(websocket);
      }
      this._socket.end();
      if (!websocket._errorEmitted) {
        websocket._errorEmitted = true;
        websocket.emit("error", err);
      }
    }
    function setCloseTimer(websocket) {
      websocket._closeTimer = setTimeout(
        websocket._socket.destroy.bind(websocket._socket),
        websocket._closeTimeout
      );
    }
    function socketOnClose() {
      const websocket = this[kWebSocket];
      this.removeListener("close", socketOnClose);
      this.removeListener("data", socketOnData);
      this.removeListener("end", socketOnEnd);
      websocket._readyState = WebSocket2.CLOSING;
      if (!this._readableState.endEmitted && !websocket._closeFrameReceived && !websocket._receiver._writableState.errorEmitted && this._readableState.length !== 0) {
        const chunk2 = this.read(this._readableState.length);
        websocket._receiver.write(chunk2);
      }
      websocket._receiver.end();
      this[kWebSocket] = void 0;
      clearTimeout(websocket._closeTimer);
      if (websocket._receiver._writableState.finished || websocket._receiver._writableState.errorEmitted) {
        websocket.emitClose();
      } else {
        websocket._receiver.on("error", receiverOnFinish);
        websocket._receiver.on("finish", receiverOnFinish);
      }
    }
    function socketOnData(chunk2) {
      if (!this[kWebSocket]._receiver.write(chunk2)) {
        this.pause();
      }
    }
    function socketOnEnd() {
      const websocket = this[kWebSocket];
      websocket._readyState = WebSocket2.CLOSING;
      websocket._receiver.end();
      this.end();
    }
    function socketOnError() {
      const websocket = this[kWebSocket];
      this.removeListener("error", socketOnError);
      this.on("error", NOOP);
      if (websocket) {
        websocket._readyState = WebSocket2.CLOSING;
        this.destroy();
      }
    }
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/stream.js
var require_stream = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/stream.js"(exports, module) {
    "use strict";
    var WebSocket2 = require_websocket();
    var { Duplex } = __require("stream");
    function emitClose(stream) {
      stream.emit("close");
    }
    function duplexOnEnd() {
      if (!this.destroyed && this._writableState.finished) {
        this.destroy();
      }
    }
    function duplexOnError(err) {
      this.removeListener("error", duplexOnError);
      this.destroy();
      if (this.listenerCount("error") === 0) {
        this.emit("error", err);
      }
    }
    function createWebSocketStream2(ws, options) {
      let terminateOnDestroy = true;
      const duplex = new Duplex({
        ...options,
        autoDestroy: false,
        emitClose: false,
        objectMode: false,
        writableObjectMode: false
      });
      ws.on("message", function message(msg, isBinary) {
        const data = !isBinary && duplex._readableState.objectMode ? msg.toString() : msg;
        if (!duplex.push(data)) ws.pause();
      });
      ws.once("error", function error(err) {
        if (duplex.destroyed) return;
        terminateOnDestroy = false;
        duplex.destroy(err);
      });
      ws.once("close", function close() {
        if (duplex.destroyed) return;
        duplex.push(null);
      });
      duplex._destroy = function(err, callback) {
        if (ws.readyState === ws.CLOSED) {
          callback(err);
          process.nextTick(emitClose, duplex);
          return;
        }
        let called = false;
        ws.once("error", function error(err2) {
          called = true;
          callback(err2);
        });
        ws.once("close", function close() {
          if (!called) callback(err);
          process.nextTick(emitClose, duplex);
        });
        if (terminateOnDestroy) ws.terminate();
      };
      duplex._final = function(callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._final(callback);
          });
          return;
        }
        if (ws._socket === null) return;
        if (ws._socket._writableState.finished) {
          callback();
          if (duplex._readableState.endEmitted) duplex.destroy();
        } else {
          ws._socket.once("finish", function finish() {
            callback();
          });
          ws.close();
        }
      };
      duplex._read = function() {
        if (ws.isPaused) ws.resume();
      };
      duplex._write = function(chunk2, encoding, callback) {
        if (ws.readyState === ws.CONNECTING) {
          ws.once("open", function open() {
            duplex._write(chunk2, encoding, callback);
          });
          return;
        }
        ws.send(chunk2, callback);
      };
      duplex.on("end", duplexOnEnd);
      duplex.on("error", duplexOnError);
      return duplex;
    }
    module.exports = createWebSocketStream2;
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/subprotocol.js
var require_subprotocol = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/subprotocol.js"(exports, module) {
    "use strict";
    var { tokenChars } = require_validation();
    function parse(header) {
      const protocols = /* @__PURE__ */ new Set();
      let start = -1;
      let end = -1;
      let i = 0;
      for (i; i < header.length; i++) {
        const code = header.charCodeAt(i);
        if (end === -1 && tokenChars[code] === 1) {
          if (start === -1) start = i;
        } else if (i !== 0 && (code === 32 || code === 9)) {
          if (end === -1 && start !== -1) end = i;
        } else if (code === 44) {
          if (start === -1) {
            throw new SyntaxError(`Unexpected character at index ${i}`);
          }
          if (end === -1) end = i;
          const protocol2 = header.slice(start, end);
          if (protocols.has(protocol2)) {
            throw new SyntaxError(`The "${protocol2}" subprotocol is duplicated`);
          }
          protocols.add(protocol2);
          start = end = -1;
        } else {
          throw new SyntaxError(`Unexpected character at index ${i}`);
        }
      }
      if (start === -1 || end !== -1) {
        throw new SyntaxError("Unexpected end of input");
      }
      const protocol = header.slice(start, i);
      if (protocols.has(protocol)) {
        throw new SyntaxError(`The "${protocol}" subprotocol is duplicated`);
      }
      protocols.add(protocol);
      return protocols;
    }
    module.exports = { parse };
  }
});

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/websocket-server.js
var require_websocket_server = __commonJS({
  "../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/lib/websocket-server.js"(exports, module) {
    "use strict";
    var EventEmitter = __require("events");
    var http = __require("http");
    var { Duplex } = __require("stream");
    var { createHash: createHash2 } = __require("crypto");
    var extension2 = require_extension();
    var PerMessageDeflate2 = require_permessage_deflate();
    var subprotocol2 = require_subprotocol();
    var WebSocket2 = require_websocket();
    var { CLOSE_TIMEOUT, GUID, kWebSocket } = require_constants();
    var keyRegex = /^[+/0-9A-Za-z]{22}==$/;
    var RUNNING = 0;
    var CLOSING = 1;
    var CLOSED = 2;
    var WebSocketServer2 = class extends EventEmitter {
      /**
       * Create a `WebSocketServer` instance.
       *
       * @param {Object} options Configuration options
       * @param {Boolean} [options.allowSynchronousEvents=true] Specifies whether
       *     any of the `'message'`, `'ping'`, and `'pong'` events can be emitted
       *     multiple times in the same tick
       * @param {Boolean} [options.autoPong=true] Specifies whether or not to
       *     automatically send a pong in response to a ping
       * @param {Number} [options.backlog=511] The maximum length of the queue of
       *     pending connections
       * @param {Boolean} [options.clientTracking=true] Specifies whether or not to
       *     track clients
       * @param {Number} [options.closeTimeout=30000] Duration in milliseconds to
       *     wait for the closing handshake to finish after `websocket.close()` is
       *     called
       * @param {Function} [options.handleProtocols] A hook to handle protocols
       * @param {String} [options.host] The hostname where to bind the server
       * @param {Number} [options.maxBufferedChunks=262144] The maximum number of
       *     buffered data chunks
       * @param {Number} [options.maxFragments=16384] The maximum number of message
       *     fragments
       * @param {Number} [options.maxPayload=104857600] The maximum allowed message
       *     size
       * @param {Number} [options.maxPendingAutoPongs=60] The maximum number of
       *     pending automatic pongs
       * @param {Boolean} [options.noServer=false] Enable no server mode
       * @param {String} [options.path] Accept only connections matching this path
       * @param {(Boolean|Object)} [options.perMessageDeflate=false] Enable/disable
       *     permessage-deflate
       * @param {Number} [options.port] The port where to bind the server
       * @param {(http.Server|https.Server)} [options.server] A pre-created HTTP/S
       *     server to use
       * @param {Boolean} [options.skipUTF8Validation=false] Specifies whether or
       *     not to skip UTF-8 validation for text and close messages
       * @param {Function} [options.verifyClient] A hook to reject connections
       * @param {Function} [options.WebSocket=WebSocket] Specifies the `WebSocket`
       *     class to use. It must be the `WebSocket` class or class that extends it
       * @param {Function} [callback] A listener for the `listening` event
       */
      constructor(options, callback) {
        super();
        options = {
          allowSynchronousEvents: true,
          autoPong: true,
          maxBufferedChunks: 256 * 1024,
          maxFragments: 16 * 1024,
          maxPayload: 100 * 1024 * 1024,
          maxPendingAutoPongs: 60,
          skipUTF8Validation: false,
          perMessageDeflate: false,
          handleProtocols: null,
          clientTracking: true,
          closeTimeout: CLOSE_TIMEOUT,
          verifyClient: null,
          noServer: false,
          backlog: null,
          // use default (511 as implemented in net.js)
          server: null,
          host: null,
          path: null,
          port: null,
          WebSocket: WebSocket2,
          ...options
        };
        if (options.port == null && !options.server && !options.noServer || options.port != null && (options.server || options.noServer) || options.server && options.noServer) {
          throw new TypeError(
            'One and only one of the "port", "server", or "noServer" options must be specified'
          );
        }
        if (options.port != null) {
          this._server = http.createServer((req, res) => {
            const body = http.STATUS_CODES[426];
            res.writeHead(426, {
              "Content-Length": body.length,
              "Content-Type": "text/plain"
            });
            res.end(body);
          });
          this._server.listen(
            options.port,
            options.host,
            options.backlog,
            callback
          );
        } else if (options.server) {
          this._server = options.server;
        }
        if (this._server) {
          const emitConnection = this.emit.bind(this, "connection");
          this._removeListeners = addListeners(this._server, {
            listening: this.emit.bind(this, "listening"),
            error: this.emit.bind(this, "error"),
            upgrade: (req, socket, head) => {
              this.handleUpgrade(req, socket, head, emitConnection);
            }
          });
        }
        if (options.perMessageDeflate === true) options.perMessageDeflate = {};
        if (options.clientTracking) {
          this.clients = /* @__PURE__ */ new Set();
          this._shouldEmitClose = false;
        }
        this.options = options;
        this._state = RUNNING;
      }
      /**
       * Returns the bound address, the address family name, and port of the server
       * as reported by the operating system if listening on an IP socket.
       * If the server is listening on a pipe or UNIX domain socket, the name is
       * returned as a string.
       *
       * @return {(Object|String|null)} The address of the server
       * @public
       */
      address() {
        if (this.options.noServer) {
          throw new Error('The server is operating in "noServer" mode');
        }
        if (!this._server) return null;
        return this._server.address();
      }
      /**
       * Stop the server from accepting new connections and emit the `'close'` event
       * when all existing connections are closed.
       *
       * @param {Function} [cb] A one-time listener for the `'close'` event
       * @public
       */
      close(cb) {
        if (this._state === CLOSED) {
          if (cb) {
            this.once("close", () => {
              cb(new Error("The server is not running"));
            });
          }
          process.nextTick(emitClose, this);
          return;
        }
        if (cb) this.once("close", cb);
        if (this._state === CLOSING) return;
        this._state = CLOSING;
        if (this.options.noServer || this.options.server) {
          if (this._server) {
            this._removeListeners();
            this._removeListeners = this._server = null;
          }
          if (this.clients) {
            if (!this.clients.size) {
              process.nextTick(emitClose, this);
            } else {
              this._shouldEmitClose = true;
            }
          } else {
            process.nextTick(emitClose, this);
          }
        } else {
          const server = this._server;
          this._removeListeners();
          this._removeListeners = this._server = null;
          server.close(() => {
            emitClose(this);
          });
        }
      }
      /**
       * See if a given request should be handled by this server instance.
       *
       * @param {http.IncomingMessage} req Request object to inspect
       * @return {Boolean} `true` if the request is valid, else `false`
       * @public
       */
      shouldHandle(req) {
        if (this.options.path) {
          const index = req.url.indexOf("?");
          const pathname = index !== -1 ? req.url.slice(0, index) : req.url;
          if (pathname !== this.options.path) return false;
        }
        return true;
      }
      /**
       * Handle a HTTP Upgrade request.
       *
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @public
       */
      handleUpgrade(req, socket, head, cb) {
        socket.on("error", socketOnError);
        const key = req.headers["sec-websocket-key"];
        const upgrade = req.headers.upgrade;
        const version = req.headers["sec-websocket-version"];
        if (req.method !== "GET") {
          const message = "Invalid HTTP method";
          abortHandshakeOrEmitwsClientError(this, req, socket, 405, message);
          return;
        }
        if (upgrade === void 0 || upgrade.toLowerCase() !== "websocket") {
          const message = "Invalid Upgrade header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (key === void 0 || !keyRegex.test(key)) {
          const message = "Missing or invalid Sec-WebSocket-Key header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
          return;
        }
        if (version !== "13" && version !== "8") {
          const message = "Missing or invalid Sec-WebSocket-Version header";
          abortHandshakeOrEmitwsClientError(this, req, socket, 400, message, {
            "Sec-WebSocket-Version": "13, 8"
          });
          return;
        }
        if (!this.shouldHandle(req)) {
          abortHandshake(socket, 400);
          return;
        }
        const secWebSocketProtocol = req.headers["sec-websocket-protocol"];
        let protocols = /* @__PURE__ */ new Set();
        if (secWebSocketProtocol !== void 0) {
          try {
            protocols = subprotocol2.parse(secWebSocketProtocol);
          } catch (err) {
            const message = "Invalid Sec-WebSocket-Protocol header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        const secWebSocketExtensions = req.headers["sec-websocket-extensions"];
        const extensions = {};
        if (this.options.perMessageDeflate && secWebSocketExtensions !== void 0) {
          const perMessageDeflate = new PerMessageDeflate2({
            ...this.options.perMessageDeflate,
            isServer: true,
            maxPayload: this.options.maxPayload
          });
          try {
            const offers = extension2.parse(secWebSocketExtensions);
            if (offers[PerMessageDeflate2.extensionName]) {
              perMessageDeflate.accept(offers[PerMessageDeflate2.extensionName]);
              extensions[PerMessageDeflate2.extensionName] = perMessageDeflate;
            }
          } catch (err) {
            const message = "Invalid or unacceptable Sec-WebSocket-Extensions header";
            abortHandshakeOrEmitwsClientError(this, req, socket, 400, message);
            return;
          }
        }
        if (this.options.verifyClient) {
          const info = {
            origin: req.headers[`${version === "8" ? "sec-websocket-origin" : "origin"}`],
            secure: !!(req.socket.authorized || req.socket.encrypted),
            req
          };
          if (this.options.verifyClient.length === 2) {
            this.options.verifyClient(info, (verified, code, message, headers) => {
              if (!verified) {
                return abortHandshake(socket, code || 401, message, headers);
              }
              this.completeUpgrade(
                extensions,
                key,
                protocols,
                req,
                socket,
                head,
                cb
              );
            });
            return;
          }
          if (!this.options.verifyClient(info)) return abortHandshake(socket, 401);
        }
        this.completeUpgrade(extensions, key, protocols, req, socket, head, cb);
      }
      /**
       * Upgrade the connection to WebSocket.
       *
       * @param {Object} extensions The accepted extensions
       * @param {String} key The value of the `Sec-WebSocket-Key` header
       * @param {Set} protocols The subprotocols
       * @param {http.IncomingMessage} req The request object
       * @param {Duplex} socket The network socket between the server and client
       * @param {Buffer} head The first packet of the upgraded stream
       * @param {Function} cb Callback
       * @throws {Error} If called more than once with the same socket
       * @private
       */
      completeUpgrade(extensions, key, protocols, req, socket, head, cb) {
        if (!socket.readable || !socket.writable) return socket.destroy();
        if (socket[kWebSocket]) {
          throw new Error(
            "server.handleUpgrade() was called more than once with the same socket, possibly due to a misconfiguration"
          );
        }
        if (this._state > RUNNING) return abortHandshake(socket, 503);
        const digest = createHash2("sha1").update(key + GUID).digest("base64");
        const headers = [
          "HTTP/1.1 101 Switching Protocols",
          "Upgrade: websocket",
          "Connection: Upgrade",
          `Sec-WebSocket-Accept: ${digest}`
        ];
        const ws = new this.options.WebSocket(null, void 0, this.options);
        if (protocols.size) {
          const protocol = this.options.handleProtocols ? this.options.handleProtocols(protocols, req) : protocols.values().next().value;
          if (protocol) {
            headers.push(`Sec-WebSocket-Protocol: ${protocol}`);
            ws._protocol = protocol;
          }
        }
        if (extensions[PerMessageDeflate2.extensionName]) {
          const params = extensions[PerMessageDeflate2.extensionName].params;
          const value = extension2.format({
            [PerMessageDeflate2.extensionName]: [params]
          });
          headers.push(`Sec-WebSocket-Extensions: ${value}`);
          ws._extensions = extensions;
        }
        this.emit("headers", headers, req);
        socket.write(headers.concat("\r\n").join("\r\n"));
        socket.removeListener("error", socketOnError);
        ws.setSocket(socket, head, {
          allowSynchronousEvents: this.options.allowSynchronousEvents,
          maxBufferedChunks: this.options.maxBufferedChunks,
          maxFragments: this.options.maxFragments,
          maxPayload: this.options.maxPayload,
          skipUTF8Validation: this.options.skipUTF8Validation
        });
        if (this.clients) {
          this.clients.add(ws);
          ws.on("close", () => {
            this.clients.delete(ws);
            if (this._shouldEmitClose && !this.clients.size) {
              process.nextTick(emitClose, this);
            }
          });
        }
        cb(ws, req);
      }
    };
    module.exports = WebSocketServer2;
    function addListeners(server, map) {
      for (const event of Object.keys(map)) server.on(event, map[event]);
      return function removeListeners() {
        for (const event of Object.keys(map)) {
          server.removeListener(event, map[event]);
        }
      };
    }
    function emitClose(server) {
      server._state = CLOSED;
      server.emit("close");
    }
    function socketOnError() {
      this.destroy();
    }
    function abortHandshake(socket, code, message, headers) {
      message = message || http.STATUS_CODES[code];
      headers = {
        Connection: "close",
        "Content-Type": "text/html",
        "Content-Length": Buffer.byteLength(message),
        ...headers
      };
      socket.once("finish", socket.destroy);
      socket.end(
        `HTTP/1.1 ${code} ${http.STATUS_CODES[code]}\r
` + Object.keys(headers).map((h) => `${h}: ${headers[h]}`).join("\r\n") + "\r\n\r\n" + message
      );
    }
    function abortHandshakeOrEmitwsClientError(server, req, socket, code, message, headers) {
      if (server.listenerCount("wsClientError")) {
        const err = new Error(message);
        Error.captureStackTrace(err, abortHandshakeOrEmitwsClientError);
        server.emit("wsClientError", err, socket, req);
      } else {
        abortHandshake(socket, code, message, headers);
      }
    }
  }
});

// src/cli.ts
var import_qrcode_terminal = __toESM(require_main(), 1);
import { existsSync as existsSync8 } from "node:fs";

// ../dsh/src/daemon.ts
import { appendFileSync, chmodSync as chmodSync4, existsSync as existsSync4, writeFileSync as writeFileSync2 } from "node:fs";

// ../../services/linkd/src/store.ts
import { DatabaseSync } from "node:sqlite";
import { hostname } from "node:os";

// ../../packages/protocol/src/constants.ts
var PROTOCOL_VERSION = 1;
var WS_PATH = "/agentbell/v1";
var WS_SUBPROTOCOL = "agentbell.v1";
var DEFAULT_LAN_PORT = 47820;
var LIMITS = {
  reqId: 32,
  lanMessageBytes: 64 * 1024,
  bleMessageBytes: 16 * 1024,
  bleDefaultMtu: 247,
  bleMinMtu: 23,
  title: 120,
  activityText: 80,
  toolName: 48,
  summary: 160,
  hostName: 32,
  connectorName: 48,
  deviceName: 40,
  snapshotSessions: 100,
  snapshotTurns: 200,
  // Base64 expands bytes by 4/3. These leave room for the JSON envelope inside
  // the 64 KiB LAN / 16 KiB BLE message ceiling (docs/05 §5.2).
  snapshotLanChunkBytes: 45 * 1024,
  snapshotBleChunkBytes: 10 * 1024,
  eventLogEntries: 2e3,
  eventLogDays: 7,
  snapshotReassemblies: 3,
  replayCacheEntries: 200,
  notifiedEntries: 200,
  freshnessMs: 12e4,
  futureSkewMs: 5 * 6e4,
  pastSkewMs: 24 * 60 * 6e4,
  lanHeartbeatMs: 3e4,
  bleHeartbeatMs: 6e4,
  lanIdleTimeoutMs: 9e4,
  bleIdleTimeoutMs: 18e4,
  lanHandshakeTimeoutMs: 1e4,
  fragmentTimeoutMs: 1e4,
  pairWindowMs: 5 * 6e4,
  pairMaxAttempts: 5,
  defaultDedupeTtlDays: 7
};
var ERROR_CODES = [
  "BAD_REQUEST",
  "UNSUPPORTED_VERSION",
  "NOT_AUTHENTICATED",
  "TOKEN_REVOKED",
  "PAIRING_REQUIRED",
  "PAIR_WINDOW_CLOSED",
  "PAIR_FAILED",
  "PAIR_LOCKED",
  "CURSOR_TOO_OLD",
  "CURSOR_EPOCH_MISMATCH",
  "SNAPSHOT_INVALID",
  "PAYLOAD_TOO_LARGE",
  "BAD_FRAGMENT",
  "BAD_HMAC",
  "RATE_LIMITED",
  "PAIR_TIMEOUT",
  "INTERNAL"
];
var CLOSE_CODES = {
  normal: 1e3,
  replaced: 4001,
  revoked: 4003
};
var HOST_ID_RE = /^host_[0-9a-f]{16}$/;
var DEVICE_ID_RE = /^dev_[0-9a-f]{16}$/;
var PAIRING_ID_RE = /^pair_[0-9a-f]{16}$/;
var SESSION_ID_RE = /^ses_[A-Za-z0-9_-]{1,60}$/;
var EVENT_ID_RE = /^[0-9a-f]{32}$/;
var TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;
var CLAIM_SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

// ../../packages/protocol/src/validation.ts
var encoder = new TextEncoder();
var ISO_UTC_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/;
var BASE64_RE = /^[A-Za-z0-9+/]*={0,2}$/;
var ProtocolError = class extends Error {
  code;
  retryAfterMs;
  constructor(code, message, retryAfterMs) {
    super(message);
    this.name = "ProtocolError";
    this.code = code;
    this.retryAfterMs = retryAfterMs;
  }
};
function isProtocolError(value) {
  return value instanceof ProtocolError;
}
function isKnownErrorCode(value) {
  return typeof value === "string" && ERROR_CODES.includes(value);
}
function isPlainObject(value) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}
function unicodeLength(value) {
  return Array.from(value).length;
}
function isIsoUtc(value) {
  return typeof value === "string" && ISO_UTC_RE.test(value) && Number.isFinite(Date.parse(value));
}
function isEpoch(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 1;
}
function isSeq(value) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}
function fail(message) {
  throw new ProtocolError("BAD_REQUEST", message);
}
function need(condition, message) {
  if (!condition) fail(message);
}
function isString(value, max, min = 0) {
  return typeof value === "string" && value.length >= min && unicodeLength(value) <= max;
}
function isInt(value, min = 0) {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min;
}
function asObject(value, what) {
  need(isPlainObject(value), `${what} must be an object`);
  return value;
}
function validateCursor(value) {
  const c = asObject(value, "cursor");
  need(isEpoch(c.epoch), "cursor.epoch must be a positive integer");
  need(isSeq(c.seq), "cursor.seq must be a non-negative integer");
}
function validateHostInfo(value) {
  const h = asObject(value, "host");
  need(isString(h.host_id, 32) && HOST_ID_RE.test(h.host_id), "host.host_id is invalid");
  need(isString(h.name, LIMITS.hostName), "host.name is invalid");
  need(isString(h.agent, 32, 1), "host.agent is invalid");
  need(isString(h.app_version, 32, 1), "host.app_version is invalid");
}
function validatePolicy(value) {
  const p = asObject(value, "policy");
  need(typeof p.notify_on_aborted === "boolean", "policy.notify_on_aborted must be boolean");
  need(typeof p.share_summary === "boolean", "policy.share_summary must be boolean");
}
function validateActivity(value) {
  const a = asObject(value, "session.activity");
  need(isString(a.text, LIMITS.activityText), "activity.text is invalid");
  need(isInt(a.step), "activity.step is invalid");
  need(isInt(a.tool_calls), "activity.tool_calls is invalid");
}
function validateSessionView(value) {
  const s = asObject(value, "session");
  need(isString(s.session_id, 64) && SESSION_ID_RE.test(s.session_id), "session.session_id is invalid");
  need(isString(s.title, LIMITS.title), "session.title is invalid");
  need(isString(s.agent, 32, 1), "session.agent is invalid");
  need(s.origin === "user" || s.origin === "derived", "session.origin is invalid");
  need(s.state === "running" || s.state === "waiting_input" || s.state === "idle" || s.state === "error", "session.state is invalid");
  need(isSeq(s.turn), "session.turn is invalid");
  need(s.started_at === null || isIsoUtc(s.started_at), "session.started_at is invalid");
  need(isIsoUtc(s.last_activity_at), "session.last_activity_at is invalid");
  need(s.activity === null || isPlainObject(s.activity), "session.activity is invalid");
  if (s.activity !== null) validateActivity(s.activity);
  need(
    s.parent_session_id === null || isString(s.parent_session_id, 64) && SESSION_ID_RE.test(s.parent_session_id),
    "session.parent_session_id is invalid"
  );
}
function validateTurnRecord(value) {
  const r = asObject(value, "record");
  need(isString(r.event_id, 32) && EVENT_ID_RE.test(r.event_id), "record.event_id is invalid");
  need(isString(r.host_id, 32) && HOST_ID_RE.test(r.host_id), "record.host_id is invalid");
  need(isString(r.session_id, 64) && SESSION_ID_RE.test(r.session_id), "record.session_id is invalid");
  need(isString(r.session_title, LIMITS.title), "record.session_title is invalid");
  need(isString(r.agent, 32, 1), "record.agent is invalid");
  need(isSeq(r.turn), "record.turn is invalid");
  need(
    r.result === "completed" || r.result === "failed" || r.result === "cancelled" || r.result === "aborted",
    "record.result is invalid"
  );
  need(isIsoUtc(r.occurred_at), "record.occurred_at is invalid");
  need(r.duration_ms === null || isInt(r.duration_ms), "record.duration_ms is invalid");
  need(r.summary === null || isString(r.summary, LIMITS.summary), "record.summary is invalid");
}
function validateDeviceInfo(value) {
  const d = asObject(value, "device");
  need(isString(d.name, LIMITS.deviceName, 1), "device.name is invalid");
  need(d.platform === "android" || d.platform === "ios", "device.platform is invalid");
  need(isString(d.app_version, 32, 1), "device.app_version is invalid");
}
function validateBase64(value, what, maxChars = 65536) {
  need(typeof value === "string" && value.length % 4 === 0 && BASE64_RE.test(value), `${what} must be standard base64`);
  need(value.length <= maxChars, `${what} is too large`);
}
function validatePayload(type, value) {
  switch (type) {
    case "hello": {
      const p = asObject(value, "payload");
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), "device_id is invalid");
      need(typeof p.token === "string" && TOKEN_RE.test(p.token), "token must be 43 base64url characters");
      need(p.link === "lan" || p.link === "ble", "link is invalid");
      need(isString(p.app_version, 32, 1), "app_version is invalid");
      if (p.cursor !== void 0) validateCursor(p.cursor);
      if (p.client_nonce !== void 0) {
        validateBase64(p.client_nonce, "client_nonce", 64);
        need(p.client_nonce.length === 24, "client_nonce must be 16 bytes");
      }
      if (p.link === "ble") need(p.client_nonce !== void 0, "client_nonce is required for BLE");
      return;
    }
    case "hello.ok": {
      const p = asObject(value, "payload");
      validateHostInfo(p.host);
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), "device_id is invalid");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isSeq(p.head_seq), "head_seq is invalid");
      need(isIsoUtc(p.server_time), "server_time is invalid");
      if (p.server_nonce !== void 0) {
        validateBase64(p.server_nonce, "server_nonce", 64);
        need(p.server_nonce.length === 24, "server_nonce must be 16 bytes");
      }
      validatePolicy(p.policy);
      need(isInt(p.dedupe_ttl_days, 1), "dedupe_ttl_days is invalid");
      if (p.ble_enabled !== void 0) need(typeof p.ble_enabled === "boolean", "ble_enabled must be boolean");
      return;
    }
    case "resync": {
      const p = asObject(value, "payload");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isSeq(p.head_seq), "head_seq is invalid");
      need(isString(p.reason, 64), "reason is invalid");
      return;
    }
    case "snapshot.get": {
      const p = asObject(value, "payload");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isInt(p.chunk_bytes, 1) && p.chunk_bytes <= LIMITS.snapshotLanChunkBytes, "chunk_bytes is invalid");
      return;
    }
    case "snapshot.begin": {
      const p = asObject(value, "payload");
      need(isString(p.snapshot_id, 64, 1) && p.snapshot_id.startsWith("snap_"), "snapshot_id is invalid");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isSeq(p.head_seq), "head_seq is invalid");
      need(isInt(p.chunk_count, 1) && p.chunk_count <= 1e5, "chunk_count is invalid");
      need(isIsoUtc(p.generated_at), "generated_at is invalid");
      return;
    }
    case "snapshot.chunk": {
      const p = asObject(value, "payload");
      need(isString(p.snapshot_id, 64, 1), "snapshot_id is invalid");
      need(isInt(p.index) && p.index <= 99999, "index is invalid");
      validateBase64(p.data, "data");
      return;
    }
    case "snapshot.end": {
      const p = asObject(value, "payload");
      need(isString(p.snapshot_id, 64, 1), "snapshot_id is invalid");
      need(typeof p.digest === "string" && /^[0-9a-f]{64}$/.test(p.digest), "digest must be 64 lowercase hex");
      return;
    }
    case "ack": {
      const p = asObject(value, "payload");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isSeq(p.seq), "seq is invalid");
      return;
    }
    case "ping": {
      const p = asObject(value, "payload");
      if (p.host_time !== void 0) need(isIsoUtc(p.host_time), "host_time is invalid");
      return;
    }
    case "pong": {
      const p = asObject(value, "payload");
      need(isIsoUtc(p.host_time), "host_time is invalid");
      return;
    }
    case "unpair": {
      const p = asObject(value, "payload");
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), "device_id is invalid");
      return;
    }
    case "unpair.ok":
      asObject(value, "payload");
      return;
    case "session.upsert": {
      const p = asObject(value, "payload");
      need(isSeq(p.seq) && p.seq > 0, "seq must be a positive integer");
      need(isEpoch(p.epoch), "epoch is invalid");
      validateSessionView(p.session);
      return;
    }
    case "session.removed": {
      const p = asObject(value, "payload");
      need(isSeq(p.seq) && p.seq > 0, "seq must be a positive integer");
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isString(p.session_id, 64) && SESSION_ID_RE.test(p.session_id), "session_id is invalid");
      need(isString(p.reason, 64, 1), "reason is invalid");
      return;
    }
    case "turn.ended": {
      const p = asObject(value, "payload");
      need(isSeq(p.seq) && p.seq > 0, "seq must be a positive integer");
      need(isEpoch(p.epoch), "epoch is invalid");
      validateTurnRecord(p.record);
      return;
    }
    case "policy.updated": {
      const p = asObject(value, "payload");
      need(isSeq(p.seq) && p.seq > 0, "seq must be a positive integer");
      need(isEpoch(p.epoch), "epoch is invalid");
      validatePolicy(p.policy);
      return;
    }
    case "pair.request": {
      const p = asObject(value, "payload");
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), "pairing_id is invalid");
      need(p.method === "qr", "method is invalid");
      need(typeof p.secret === "string" && CLAIM_SECRET_RE.test(p.secret), "secret must be 43 base64url characters");
      validateDeviceInfo(p.device);
      return;
    }
    case "pair.pake": {
      const p = asObject(value, "payload");
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), "pairing_id is invalid");
      need(p.step === "start" || p.step === "reply" || p.step === "confirm", "step is invalid");
      for (const key of ["msg", "salt", "confirm", "proof"]) {
        if (p[key] !== void 0) validateBase64(p[key], key, 4096);
      }
      if (p.device !== void 0) validateDeviceInfo(p.device);
      return;
    }
    case "pair.complete": {
      const p = asObject(value, "payload");
      need(isString(p.pairing_id, 32) && PAIRING_ID_RE.test(p.pairing_id), "pairing_id is invalid");
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), "device_id is invalid");
      need(typeof p.proof === "string" && p.proof.length > 0 && p.proof.length <= 4096, "proof is invalid");
      return;
    }
    case "pair.ok": {
      const p = asObject(value, "payload");
      need(isString(p.device_id, 32) && DEVICE_ID_RE.test(p.device_id), "device_id is invalid");
      need(typeof p.token === "string" && TOKEN_RE.test(p.token), "token must be 43 base64url characters");
      validateHostInfo(p.host);
      need(isEpoch(p.epoch), "epoch is invalid");
      need(isSeq(p.head_seq), "head_seq is invalid");
      validatePolicy(p.policy);
      need(typeof p.ble_enabled === "boolean", "ble_enabled must be boolean");
      return;
    }
    case "error": {
      const p = asObject(value, "payload");
      need(typeof p.code === "string" && isKnownErrorCode(p.code), "error code is invalid");
      need(isString(p.message, 512), "error message is invalid");
      if (p.retry_after_ms !== void 0) need(isInt(p.retry_after_ms), "retry_after_ms is invalid");
      return;
    }
    default:
      return;
  }
}
function parseEnvelope(input, options = {}) {
  let parsed;
  if (typeof input === "string") {
    const bytes = encoder.encode(input);
    if (options.maxBytes !== void 0 && bytes.byteLength > options.maxBytes) {
      throw new ProtocolError("PAYLOAD_TOO_LARGE", "message exceeds transport limit");
    }
    try {
      parsed = JSON.parse(input);
    } catch {
      throw new ProtocolError("BAD_REQUEST", "invalid JSON");
    }
  } else if (input instanceof Uint8Array) {
    if (options.maxBytes !== void 0 && input.byteLength > options.maxBytes) {
      throw new ProtocolError("PAYLOAD_TOO_LARGE", "message exceeds transport limit");
    }
    let text;
    try {
      text = new TextDecoder("utf-8", { fatal: true }).decode(input);
      parsed = JSON.parse(text);
    } catch {
      throw new ProtocolError("BAD_REQUEST", "invalid JSON");
    }
  } else {
    parsed = input;
  }
  need(isPlainObject(parsed), "envelope must be an object");
  if (parsed.v !== PROTOCOL_VERSION) {
    throw new ProtocolError("UNSUPPORTED_VERSION", "unsupported protocol version");
  }
  need(isString(parsed.type, 64, 1), "type is invalid");
  need(parsed.req_id === void 0 || isString(parsed.req_id, LIMITS.reqId), "req_id is invalid");
  need(isPlainObject(parsed.payload), "payload must be an object");
  validatePayload(parsed.type, parsed.payload);
  return parsed;
}
function encodeEnvelope(type, payload, reqId) {
  const env = { v: 1, type, payload };
  if (reqId !== void 0) env.req_id = reqId;
  return JSON.stringify(env);
}
function errorEnvelope(code, message, reqId, retryAfterMs) {
  const payload = { code, message };
  if (retryAfterMs !== void 0) payload.retry_after_ms = retryAfterMs;
  return encodeEnvelope("error", payload, reqId);
}

// ../../packages/protocol/src/ids.ts
var encoder2 = new TextEncoder();
var B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
var B64URL = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
function utf8(value) {
  return encoder2.encode(value);
}
function hexEncode(bytes) {
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}
function encodeBytes(bytes, alphabet, padded) {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += alphabet[b0 >> 2];
    out += alphabet[(b0 & 3) << 4 | b1 >> 4];
    out += i + 1 < bytes.length ? alphabet[(b1 & 15) << 2 | b2 >> 6] : padded ? "=" : "";
    out += i + 2 < bytes.length ? alphabet[b2 & 63] : padded ? "=" : "";
  }
  return out;
}
function decodeBytes(text, alphabet) {
  let clean = text;
  if (clean.length % 4 === 1 || !/^[A-Za-z0-9+/]*={0,2}$/.test(clean)) throw new Error("invalid base64");
  const padded = clean.endsWith("=") || clean.length % 4 === 0 ? clean : clean + "=".repeat(4 - clean.length % 4);
  const out = [];
  for (let i = 0; i < padded.length; i += 4) {
    const c0 = alphabet.indexOf(padded[i]);
    const c1 = alphabet.indexOf(padded[i + 1]);
    if (c0 < 0 || c1 < 0) throw new Error("invalid base64");
    const eq2 = padded[i + 2] === "=";
    const eq3 = padded[i + 3] === "=";
    const c2 = eq2 ? 0 : alphabet.indexOf(padded[i + 2]);
    const c3 = eq3 ? 0 : alphabet.indexOf(padded[i + 3]);
    if (c2 < 0 || c3 < 0) throw new Error("invalid base64");
    out.push(c0 << 2 | c1 >> 4);
    if (!eq2) out.push((c1 & 15) << 4 | c2 >> 2);
    if (!eq3) {
      if (eq2) throw new Error("invalid base64 padding");
      out.push((c2 & 3) << 6 | c3);
    }
  }
  return new Uint8Array(out);
}
function bytesToBase64(bytes) {
  return encodeBytes(bytes, B64, true);
}
function bytesToBase64Url(bytes) {
  return encodeBytes(bytes, B64URL, false);
}
function base64UrlToBytes(text) {
  return decodeBytes(text.replace(/-/g, "+").replace(/_/g, "/"), B64);
}
var webCrypto = () => {
  const c = globalThis.crypto;
  if (!c?.subtle) throw new Error("Web Crypto API is required");
  return c;
};
function randomBytes(length) {
  const out = new Uint8Array(length);
  webCrypto().getRandomValues(out);
  return out;
}
function randomHex(bytes) {
  return hexEncode(randomBytes(bytes));
}
function newHostId() {
  return `host_${randomHex(8)}`;
}
function newDeviceId() {
  return `dev_${randomHex(8)}`;
}
function newPairingId() {
  return `pair_${randomHex(8)}`;
}
function newDeviceToken() {
  return bytesToBase64Url(randomBytes(32));
}
function newClaimSecret() {
  return bytesToBase64Url(randomBytes(32));
}
function newSnapshotId() {
  return `snap_${randomHex(8)}`;
}
async function sha256(bytes) {
  return new Uint8Array(await webCrypto().subtle.digest("SHA-256", bytes));
}
async function sha256Hex(bytes) {
  return hexEncode(await sha256(bytes));
}
async function sha256HexOfText(text) {
  return sha256Hex(utf8(text));
}
function eventIdMaterial(hostId, sessionId, turn) {
  return `agb:v1:${hostId}:${sessionId}:${turn}`;
}
async function computeEventId(hostId, sessionId, turn) {
  return (await sha256HexOfText(eventIdMaterial(hostId, sessionId, turn))).slice(0, 32);
}
async function hkdfSha256(ikm, salt, info, lengthBytes) {
  const subtle = webCrypto().subtle;
  const key = await subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  const bits = await subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    lengthBytes * 8
  );
  return new Uint8Array(bits);
}
async function deriveBleRoot(tokenBase64Url, hostId, deviceId) {
  return hkdfSha256(
    base64UrlToBytes(tokenBase64Url),
    utf8("agb:v1:ble-root"),
    utf8(`${hostId}:${deviceId}`),
    32
  );
}
function timingSafeEqual(a, b) {
  let diff = a.length ^ b.length;
  const n = Math.max(a.length, b.length);
  for (let i = 0; i < n; i++) diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  return diff === 0;
}

// ../../packages/protocol/src/snapshot.ts
function canonicalSnapshotPayload(sessions, turns) {
  const sortedSessions = [...sessions].sort((a, b) => a.session_id.localeCompare(b.session_id)).slice(0, LIMITS.snapshotSessions);
  const limitedTurns = turns.slice(0, LIMITS.snapshotTurns);
  return { sessions: sortedSessions, turns: limitedTurns };
}
function snapshotJson(snapshot) {
  return JSON.stringify(snapshot);
}
async function buildSnapshot(input) {
  if (!Number.isInteger(input.chunkBytes) || input.chunkBytes < 256) {
    throw new ProtocolError("BAD_REQUEST", "chunk_bytes must be an integer >= 256");
  }
  if (!Number.isInteger(input.epoch) || input.epoch < 1 || !Number.isInteger(input.headSeq) || input.headSeq < 0) {
    throw new ProtocolError("BAD_REQUEST", "invalid epoch or head_seq");
  }
  const snapshot = canonicalSnapshotPayload(input.sessions, input.turns);
  const json = snapshotJson(snapshot);
  const raw = utf8(json);
  const digest = await sha256Hex(raw);
  const probeData = "A".repeat(Math.ceil(input.chunkBytes / 3) * 4);
  const probe = JSON.stringify({
    v: 1,
    type: "snapshot.chunk",
    payload: { snapshot_id: input.snapshotId, index: 999999, data: probeData }
  });
  if (utf8(probe).length > input.maxMessageBytes) {
    throw new ProtocolError("PAYLOAD_TOO_LARGE", "chunk_bytes does not fit the link message limit");
  }
  const chunks = [];
  for (let offset = 0; offset < raw.length; offset += input.chunkBytes) {
    chunks.push(raw.subarray(offset, Math.min(raw.length, offset + input.chunkBytes)));
  }
  if (chunks.length === 0) chunks.push(new Uint8Array(0));
  if (chunks.length > 65535) throw new ProtocolError("PAYLOAD_TOO_LARGE", "snapshot has too many chunks");
  const begin = {
    snapshot_id: input.snapshotId,
    epoch: input.epoch,
    head_seq: input.headSeq,
    chunk_count: chunks.length,
    generated_at: input.generatedAt
  };
  const chunkPayloads = chunks.map((chunk2, index) => ({
    snapshot_id: input.snapshotId,
    index,
    data: bytesToBase64(chunk2)
  }));
  const end = { snapshot_id: input.snapshotId, digest };
  return { snapshot, json, digest, chunks, begin, chunkPayloads, end };
}

// ../../services/linkd/src/store.ts
var SCHEMA_VERSION = 1;
var DEFAULT_POLICY = { notify_on_aborted: false, share_summary: false };
function cleanHostName(value) {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return Array.from(cleaned).slice(0, LIMITS.hostName).join("") || "AgentBell Host";
}
function canonicalJson(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (value !== null && typeof value === "object") {
    const obj = value;
    return `{${Object.keys(obj).sort().map((key) => `${JSON.stringify(key)}:${canonicalJson(obj[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}
function isPolicy(value) {
  return value !== null && typeof value === "object" && typeof value.notify_on_aborted === "boolean" && typeof value.share_summary === "boolean";
}
var LinkdStore = class {
  db;
  nowMs;
  closed = false;
  constructor(path, options = {}) {
    if (options.hostId !== void 0 && !HOST_ID_RE.test(options.hostId)) {
      throw new Error("hostId must match host_[0-9a-f]{16}");
    }
    if (options.epoch !== void 0 && (!Number.isInteger(options.epoch) || options.epoch < 1)) {
      throw new Error("epoch must be a positive integer");
    }
    this.nowMs = options.now ?? (() => Date.now());
    this.db = new DatabaseSync(path);
    this.db.exec("PRAGMA foreign_keys = ON");
    this.db.exec("PRAGMA busy_timeout = 3000");
    if (path !== ":memory:") this.db.exec("PRAGMA journal_mode = WAL");
    this.migrate();
    this.bootstrap(options);
  }
  migrate() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS sessions (
        session_id TEXT PRIMARY KEY,
        view_json TEXT NOT NULL,
        updated_seq INTEGER NOT NULL,
        last_activity_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS turns (
        event_id TEXT PRIMARY KEY,
        host_seq INTEGER NOT NULL UNIQUE,
        record_json TEXT NOT NULL,
        occurred_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS events (
        seq INTEGER PRIMARY KEY,
        type TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        created_at TEXT NOT NULL,
        created_ms INTEGER NOT NULL
      );
      CREATE TABLE IF NOT EXISTS devices (
        device_id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        platform TEXT NOT NULL,
        app_version TEXT NOT NULL,
        token_hash TEXT NOT NULL,
        token_salt TEXT NOT NULL,
        ble_root TEXT NOT NULL,
        created_at TEXT NOT NULL,
        last_cursor_epoch INTEGER,
        last_cursor_seq INTEGER NOT NULL DEFAULT 0,
        last_seen_at TEXT,
        revoked_at TEXT
      );
      CREATE TABLE IF NOT EXISTS pairings (
        pairing_id TEXT PRIMARY KEY,
        secret_hash TEXT NOT NULL,
        created_at TEXT NOT NULL,
        expires_at_ms INTEGER NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        used_at TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_sessions_activity ON sessions(last_activity_at DESC);
      CREATE INDEX IF NOT EXISTS idx_turns_seq ON turns(host_seq DESC);
      CREATE INDEX IF NOT EXISTS idx_events_created ON events(created_ms);
    `);
    if (this.getMeta("schema_version") === void 0) this.setMeta("schema_version", String(SCHEMA_VERSION));
  }
  bootstrap(options) {
    const existingHostId = this.getMeta("host_id");
    if (existingHostId !== void 0) {
      if (!HOST_ID_RE.test(existingHostId)) throw new Error("stored host_id is invalid");
      if (options.hostId !== void 0 && options.hostId !== existingHostId) {
        throw new Error("host_id mismatch: a data reset requires a new database");
      }
    } else {
      this.setMeta("host_id", options.hostId ?? newHostId());
    }
    if (this.getMeta("epoch") === void 0) this.setMeta("epoch", String(options.epoch ?? 1));
    if (this.getMeta("host_seq") === void 0) this.setMeta("host_seq", "0");
    if (this.getMeta("host_name") === void 0) {
      this.setMeta("host_name", cleanHostName(options.hostName ?? hostname()));
    }
    if (this.getMeta("policy_json") === void 0) this.setMeta("policy_json", JSON.stringify(DEFAULT_POLICY));
    if (this.getMeta("agent_version") === void 0) this.setMeta("agent_version", options.agentVersion ?? "0.2.0");
    if (this.getMeta("created_at") === void 0) this.setMeta("created_at", this.isoNow());
  }
  isoNow() {
    return new Date(this.nowMs()).toISOString();
  }
  getMeta(key) {
    const row = this.db.prepare("SELECT value FROM meta WHERE key = ?").get(key);
    return row?.value;
  }
  setMeta(key, value) {
    this.db.prepare("INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(key, value);
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const value = fn();
      this.db.exec("COMMIT");
      return value;
    } catch (error) {
      try {
        this.db.exec("ROLLBACK");
      } catch {
      }
      throw error;
    }
  }
  assertOpen() {
    if (this.closed) throw new Error("store is closed");
  }
  get hostId() {
    return this.getMeta("host_id");
  }
  epoch() {
    return Number(this.getMeta("epoch"));
  }
  headSeq() {
    return Number(this.getMeta("host_seq"));
  }
  hostName() {
    return this.getMeta("host_name");
  }
  /** Rename the computer shown on paired phones. Persisted in the same meta table. */
  setHostName(value) {
    const next = cleanHostName(value);
    this.setMeta("host_name", next);
    return next;
  }
  policy() {
    const parsed = JSON.parse(this.getMeta("policy_json"));
    if (!isPolicy(parsed)) throw new Error("stored policy is invalid");
    return { notify_on_aborted: parsed.notify_on_aborted, share_summary: parsed.share_summary };
  }
  hostInfo() {
    return {
      host_id: this.hostId,
      name: this.hostName(),
      agent: "dsh",
      app_version: this.getMeta("agent_version")
    };
  }
  /** Allocate the next host_seq. Callers must hold a write transaction. */
  nextSeq() {
    const seq = this.headSeq() + 1;
    this.setMeta("host_seq", String(seq));
    return seq;
  }
  appendEvent(seq, type, payload) {
    const createdAt = this.isoNow();
    this.db.prepare("INSERT INTO events (seq, type, payload_json, created_at, created_ms) VALUES (?, ?, ?, ?, ?)").run(seq, type, JSON.stringify(payload), createdAt, this.nowMs());
    return { seq, type, payload, createdAt };
  }
  pruneTurns() {
    this.db.prepare(
      "DELETE FROM turns WHERE host_seq NOT IN (SELECT host_seq FROM turns ORDER BY host_seq DESC LIMIT ?)"
    ).run(LIMITS.snapshotTurns);
  }
  currentSession(sessionId) {
    const row = this.db.prepare("SELECT view_json FROM sessions WHERE session_id = ?").get(sessionId);
    return row ? JSON.parse(row.view_json) : void 0;
  }
  rememberSession(view, seq) {
    this.db.prepare(
      `INSERT INTO sessions (session_id, view_json, updated_seq, last_activity_at)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(session_id) DO UPDATE SET
           view_json = excluded.view_json,
           updated_seq = excluded.updated_seq,
           last_activity_at = excluded.last_activity_at`
    ).run(view.session_id, JSON.stringify(view), seq, view.last_activity_at);
  }
  /**
   * Apply one reducer transaction's operations. All ops either commit together
   * or roll back together; identical session projections and duplicate end
   * records consume no seq.
   */
  applyOps(ops) {
    this.assertOpen();
    const applied = [];
    let skipped = 0;
    const epoch = this.epoch();
    this.transaction(() => {
      for (const op of ops) {
        if (op.kind === "session.upsert") {
          validateSessionView(op.session);
          const view = op.session;
          const existing = this.currentSession(view.session_id);
          if (existing && canonicalJson(existing) === canonicalJson(view)) {
            skipped += 1;
            continue;
          }
          const seq = this.nextSeq();
          const payload = { seq, epoch, session: view };
          this.rememberSession(view, seq);
          applied.push(this.appendEvent(seq, "session.upsert", payload));
        } else if (op.kind === "session.removed") {
          if (!this.currentSession(op.session_id)) {
            skipped += 1;
            continue;
          }
          this.db.prepare("DELETE FROM sessions WHERE session_id = ?").run(op.session_id);
          const seq = this.nextSeq();
          const payload = {
            seq,
            epoch,
            session_id: op.session_id,
            reason: op.reason
          };
          applied.push(this.appendEvent(seq, "session.removed", payload));
        } else if (op.kind === "turn.ended") {
          validateTurnRecord(op.record);
          const duplicate = this.db.prepare("SELECT 1 AS present FROM turns WHERE event_id = ?").get(op.record.event_id);
          if (duplicate) {
            skipped += 1;
            continue;
          }
          const record = this.policy().share_summary === false ? { ...op.record, summary: null } : { ...op.record };
          const seq = this.nextSeq();
          this.db.prepare("INSERT INTO turns (event_id, host_seq, record_json, occurred_at) VALUES (?, ?, ?, ?)").run(record.event_id, seq, JSON.stringify(record), record.occurred_at);
          this.pruneTurns();
          const payload = { seq, epoch, record };
          applied.push(this.appendEvent(seq, "turn.ended", payload));
        } else {
          throw new Error("unknown projection operation");
        }
      }
    });
    return { applied, skipped, headSeq: this.headSeq() };
  }
  /**
   * Change host policy atomically. Ending-summary payloads already in the
   * snapshot or still unsent in the event log are redacted when summaries are
   * switched off; no old turn.ended message is rewritten or resent.
   */
  setPolicy(patch) {
    this.assertOpen();
    const current = this.policy();
    const next = {
      notify_on_aborted: patch.notify_on_aborted ?? current.notify_on_aborted,
      share_summary: patch.share_summary ?? current.share_summary
    };
    if (typeof next.notify_on_aborted !== "boolean" || typeof next.share_summary !== "boolean") {
      throw new Error("policy flags must be booleans");
    }
    if (next.notify_on_aborted === current.notify_on_aborted && next.share_summary === current.share_summary) {
      return { changed: false, policy: current };
    }
    let event;
    const epoch = this.epoch();
    this.transaction(() => {
      if (next.share_summary === false) {
        const turnRows = this.db.prepare("SELECT event_id, record_json FROM turns").all();
        const updateTurn = this.db.prepare("UPDATE turns SET record_json = ? WHERE event_id = ?");
        for (const row of turnRows) {
          const record = JSON.parse(row.record_json);
          if (record.summary !== null) {
            record.summary = null;
            updateTurn.run(JSON.stringify(record), row.event_id);
          }
        }
        const eventRows = this.db.prepare("SELECT seq, payload_json FROM events WHERE type = 'turn.ended'").all();
        const updateEvent = this.db.prepare("UPDATE events SET payload_json = ? WHERE seq = ?");
        for (const row of eventRows) {
          const payload2 = JSON.parse(row.payload_json);
          if (payload2.record.summary !== null) {
            payload2.record.summary = null;
            updateEvent.run(JSON.stringify(payload2), row.seq);
          }
        }
      }
      this.setMeta("policy_json", JSON.stringify(next));
      const seq = this.nextSeq();
      const payload = { seq, epoch, policy: next };
      event = this.appendEvent(seq, "policy.updated", payload);
    });
    return { changed: true, policy: next, event };
  }
  eventsAfter(afterSeq) {
    const rows = this.db.prepare("SELECT seq, type, payload_json, created_at FROM events WHERE seq > ? ORDER BY seq ASC").all(afterSeq);
    return rows.map((row) => ({
      seq: row.seq,
      type: row.type,
      payload: JSON.parse(row.payload_json),
      createdAt: row.created_at
    }));
  }
  eventCount() {
    const row = this.db.prepare("SELECT COUNT(*) AS count FROM events").get();
    return Number(row.count);
  }
  /**
   * Decide whether the phone's cursor can resume incrementally, and return the
   * exact replay (ordered by host_seq) when it can. Callers send a `resync`
   * message and wait for `snapshot.get` otherwise.
   */
  planSync(cursor) {
    const epoch = this.epoch();
    const headSeq = this.headSeq();
    if (!cursor) return { epoch, headSeq, mode: "resync", resyncReason: "CURSOR_TOO_OLD", events: [] };
    if (cursor.epoch !== epoch) {
      return { epoch, headSeq, mode: "resync", resyncReason: "CURSOR_EPOCH_MISMATCH", events: [] };
    }
    const minRow = this.db.prepare("SELECT MIN(seq) AS min_seq FROM events").get();
    const floor = minRow.min_seq === null ? headSeq : Number(minRow.min_seq) - 1;
    if (!Number.isInteger(cursor.seq) || cursor.seq < floor || cursor.seq > headSeq) {
      return { epoch, headSeq, mode: "resync", resyncReason: "CURSOR_TOO_OLD", events: [] };
    }
    return { epoch, headSeq, mode: "incremental", events: this.eventsAfter(cursor.seq) };
  }
  /**
   * Retention: keep the latest 2,000 events, and only those younger than 7
   * days. The projection is unaffected; cursors older than the floor resync.
   */
  prune(nowMs = this.nowMs()) {
    this.assertOpen();
    const head = this.headSeq();
    const cutoffMs = nowMs - LIMITS.eventLogDays * 24 * 60 * 60 * 1e3;
    let deleted = 0;
    this.transaction(() => {
      const old = this.db.prepare("DELETE FROM events WHERE created_ms < ?").run(cutoffMs);
      deleted += Number(old.changes);
      const over = this.db.prepare("DELETE FROM events WHERE seq <= ?").run(head - LIMITS.eventLogEntries);
      deleted += Number(over.changes);
    });
    const minRow = this.db.prepare("SELECT MIN(seq) AS min_seq FROM events").get();
    return {
      deleted,
      headSeq: head,
      minRetainedCursor: minRow.min_seq === null ? head : Number(minRow.min_seq) - 1
    };
  }
  /** Current projection capped to the snapshot rules (active sessions first). */
  snapshotPayload() {
    const rows = this.db.prepare("SELECT view_json FROM sessions").all();
    const sessions = rows.map((row) => JSON.parse(row.view_json));
    sessions.sort((a, b) => {
      const aActive = a.state === "running" || a.state === "waiting_input" ? 0 : 1;
      const bActive = b.state === "running" || b.state === "waiting_input" ? 0 : 1;
      if (aActive !== bActive) return aActive - bActive;
      const byTime = b.last_activity_at.localeCompare(a.last_activity_at);
      return byTime !== 0 ? byTime : a.session_id.localeCompare(b.session_id);
    });
    const turnRows = this.db.prepare("SELECT record_json FROM turns ORDER BY host_seq DESC LIMIT ?").all(LIMITS.snapshotTurns);
    const turns = turnRows.map((row) => JSON.parse(row.record_json)).reverse();
    return canonicalSnapshotPayload(sessions.slice(0, LIMITS.snapshotSessions), turns);
  }
  /**
   * Build the begin/chunk/end sequence for a fresh snapshot. LAN uses 45 KiB
   * raw JSON chunks and BLE 10 KiB so the base64 JSON envelope fits 64 KiB /
   * 16 KiB respectively (docs/05 §5.2; docs/04 chunk_bytes note).
   */
  async buildSnapshotFor(link, snapshotId, generatedAt = this.isoNow(), requestedChunkBytes) {
    const snapshot = this.snapshotPayload();
    const ceiling = link === "lan" ? LIMITS.snapshotLanChunkBytes : LIMITS.snapshotBleChunkBytes;
    const chunkBytes = requestedChunkBytes === void 0 ? ceiling : Math.min(ceiling, Math.max(256, Math.floor(requestedChunkBytes)));
    const maxMessageBytes = link === "lan" ? LIMITS.lanMessageBytes : LIMITS.bleMessageBytes;
    return buildSnapshot({
      snapshotId,
      epoch: this.epoch(),
      headSeq: this.headSeq(),
      generatedAt,
      sessions: snapshot.sessions,
      turns: snapshot.turns,
      chunkBytes,
      maxMessageBytes
    });
  }
  upsertDevice(device) {
    this.assertOpen();
    if (!/^dev_[0-9a-f]{16}$/.test(device.device_id)) throw new Error("invalid device_id");
    if (device.platform !== "android" && device.platform !== "ios") throw new Error("invalid platform");
    const now = this.isoNow();
    this.db.prepare(
      `INSERT INTO devices (device_id, name, platform, app_version, token_hash, token_salt, ble_root, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(device_id) DO UPDATE SET
           name = excluded.name,
           platform = excluded.platform,
           app_version = excluded.app_version,
           token_hash = excluded.token_hash,
           token_salt = excluded.token_salt,
           ble_root = excluded.ble_root,
           revoked_at = NULL`
    ).run(
      device.device_id,
      device.name,
      device.platform,
      device.app_version,
      device.token_hash,
      device.token_salt,
      device.ble_root,
      now
    );
  }
  listDevices() {
    const rows = this.db.prepare(
      `SELECT device_id, name, platform, app_version, created_at,
                last_cursor_epoch, last_cursor_seq, last_seen_at, revoked_at
         FROM devices ORDER BY created_at ASC, device_id ASC`
    ).all();
    return rows.map((row) => ({ ...row }));
  }
  revokeDevice(deviceId) {
    const result = this.db.prepare("UPDATE devices SET revoked_at = ? WHERE device_id = ? AND revoked_at IS NULL").run(this.isoNow(), deviceId);
    return Number(result.changes) > 0;
  }
  deviceAuth(deviceId) {
    const row = this.db.prepare(
      `SELECT device_id, name, platform, app_version, token_hash, token_salt, ble_root, created_at, revoked_at
         FROM devices WHERE device_id = ?`
    ).get(deviceId);
    return row ? { ...row } : void 0;
  }
  /** Update last_seen without changing the acknowledged cursor. */
  touchDevice(deviceId) {
    this.db.prepare("UPDATE devices SET last_seen_at = ? WHERE device_id = ? AND revoked_at IS NULL").run(this.isoNow(), deviceId);
  }
  createPairing(pairingId, secretHash, expiresAtMs) {
    this.db.prepare(
      `INSERT INTO pairings (pairing_id, secret_hash, created_at, expires_at_ms)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(pairing_id) DO UPDATE SET
           secret_hash = excluded.secret_hash,
           created_at = excluded.created_at,
           expires_at_ms = excluded.expires_at_ms,
           attempts = 0,
           used_at = NULL`
    ).run(pairingId, secretHash, this.isoNow(), expiresAtMs);
  }
  getPairing(pairingId) {
    const row = this.db.prepare("SELECT pairing_id, secret_hash, created_at, expires_at_ms, attempts, used_at FROM pairings WHERE pairing_id = ?").get(pairingId);
    return row ? { ...row } : void 0;
  }
  /** Increment attempts atomically and return the new counter. */
  registerPairingFailure(pairingId) {
    this.db.prepare("UPDATE pairings SET attempts = attempts + 1 WHERE pairing_id = ?").run(pairingId);
    return this.getPairing(pairingId)?.attempts ?? LIMITS.pairMaxAttempts;
  }
  /** Atomically mark a pairing as used if it is unused and not expired. */
  consumePairing(pairingId, nowMs) {
    const result = this.db.prepare("UPDATE pairings SET used_at = ? WHERE pairing_id = ? AND used_at IS NULL AND expires_at_ms > ?").run(new Date(nowMs).toISOString(), pairingId, nowMs);
    return Number(result.changes) > 0;
  }
  /** Invalidate every pending pairing record (used when a window closes). */
  closePendingPairings() {
    this.db.prepare("UPDATE pairings SET used_at = ? WHERE used_at IS NULL").run(this.isoNow());
  }
  /** Record an applied incremental cursor. Invalid or backwards ACKs are ignored. */
  ackDevice(deviceId, ack) {
    const epoch = this.epoch();
    const headSeq = this.headSeq();
    if (ack.epoch !== epoch || !Number.isInteger(ack.seq) || ack.seq < 0 || ack.seq > headSeq) return false;
    const result = this.db.prepare(
      `UPDATE devices SET
           last_cursor_epoch = ?, last_cursor_seq = ?, last_seen_at = ?
         WHERE device_id = ?
           AND revoked_at IS NULL
           AND (last_cursor_epoch IS NULL OR last_cursor_epoch != ? OR last_cursor_seq < ?)`
    ).run(ack.epoch, ack.seq, this.isoNow(), deviceId, ack.epoch, ack.seq);
    if (Number(result.changes) > 0) return true;
    const present = this.db.prepare("SELECT 1 AS present FROM devices WHERE device_id = ? AND revoked_at IS NULL").get(deviceId);
    return Boolean(present);
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    this.db.close();
  }
};

// ../../services/linkd/src/cert.ts
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
function ensureHostCertificate(dataDir, hostId) {
  const identityDir = join(dataDir, "identity");
  mkdirSync(identityDir, { recursive: true, mode: 448 });
  const certPath = join(identityDir, "host.crt");
  const keyPath = join(identityDir, "host.key");
  let usable = false;
  if (existsSync(certPath) && existsSync(keyPath)) {
    try {
      const existing = new X509Certificate(readFileSync(certPath));
      usable = existing.subject.includes(`CN=agentbell/${hostId}`) && Date.parse(existing.validTo) > Date.now();
    } catch {
      usable = false;
    }
  }
  if (!usable) {
    execFileSync(
      "openssl",
      [
        "req",
        "-x509",
        "-newkey",
        "ec",
        "-pkeyopt",
        "ec_paramgen_curve:prime256v1",
        "-nodes",
        "-keyout",
        keyPath,
        "-out",
        certPath,
        "-days",
        "3650",
        "-subj",
        `/CN=agentbell\\/${hostId}`
      ],
      { stdio: "ignore" }
    );
  }
  chmodSync(keyPath, 384);
  const certPem = readFileSync(certPath, "utf8");
  const keyPem = readFileSync(keyPath, "utf8");
  const fingerprint = new X509Certificate(certPem).fingerprint256.replace(/:/g, "").toLowerCase();
  return { certPath, keyPath, certPem, keyPem, fingerprint };
}

// ../../services/linkd/src/server.ts
import { createServer } from "node:https";
import { networkInterfaces } from "node:os";

// ../../node_modules/.pnpm/ws@8.23.2/node_modules/ws/wrapper.mjs
var import_stream = __toESM(require_stream(), 1);
var import_extension = __toESM(require_extension(), 1);
var import_permessage_deflate = __toESM(require_permessage_deflate(), 1);
var import_receiver = __toESM(require_receiver(), 1);
var import_sender = __toESM(require_sender(), 1);
var import_subprotocol = __toESM(require_subprotocol(), 1);
var import_websocket = __toESM(require_websocket(), 1);
var import_websocket_server = __toESM(require_websocket_server(), 1);

// ../../services/linkd/src/server.ts
function isPrivateIpv4(address) {
  if (address.startsWith("10.") || address.startsWith("192.168.")) return true;
  const second = Number(address.split(".")[1]);
  return address.startsWith("172.") && second >= 16 && second <= 31;
}
function pickLanAddress() {
  for (const entries of Object.values(networkInterfaces())) {
    for (const entry of entries ?? []) {
      if (!entry.internal && entry.family === "IPv4" && isPrivateIpv4(entry.address)) return entry.address;
    }
  }
  return void 0;
}
function formatHostForUrl(host) {
  return host.includes(":") && !host.startsWith("[") ? `[${host}]` : host;
}
function toUint8Array(data) {
  if (Buffer.isBuffer(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  if (data instanceof ArrayBuffer) return new Uint8Array(data);
  if (Array.isArray(data)) {
    const buffer = Buffer.concat(data);
    return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  }
  return new Uint8Array(0);
}
function cleanDeviceName(value) {
  const cleaned = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return Array.from(cleaned).slice(0, LIMITS.deviceName).join("") || "AgentBell Phone";
}
var LinkdServer = class {
  store;
  dataDir;
  nowMs;
  enableBle;
  advertiseHost;
  logger;
  hostBind;
  portRequested;
  certificate;
  server = null;
  wss = null;
  connections = /* @__PURE__ */ new Set();
  byDevice = /* @__PURE__ */ new Map();
  activePairing = null;
  boundPort = 0;
  constructor(options) {
    this.store = options.store;
    this.dataDir = options.dataDir;
    this.nowMs = options.now ?? (() => Date.now());
    this.enableBle = options.enableBle ?? false;
    this.advertiseHost = options.advertiseHost;
    this.logger = options.logger ?? (() => {
    });
    this.hostBind = options.host ?? "127.0.0.1";
    this.portRequested = options.port ?? DEFAULT_LAN_PORT;
  }
  get fingerprint() {
    return this.certificate.fingerprint;
  }
  get port() {
    return this.boundPort;
  }
  get lanHost() {
    if (this.advertiseHost) return this.advertiseHost;
    if (this.hostBind === "0.0.0.0" || this.hostBind === "::") return pickLanAddress() ?? "127.0.0.1";
    return this.hostBind;
  }
  get wssUrl() {
    return `wss://${formatHostForUrl(this.lanHost)}:${this.boundPort}${WS_PATH}`;
  }
  get pairing() {
    return this.activePairing?.window ?? null;
  }
  onlineDeviceIds() {
    return [...this.byDevice.keys()];
  }
  async start() {
    if (this.server) return { host: this.lanHost, port: this.boundPort };
    this.certificate = ensureHostCertificate(this.dataDir, this.store.hostId);
    const httpsServer = createServer({ key: this.certificate.keyPem, cert: this.certificate.certPem }, (_req, res) => {
      res.writeHead(404, { "content-type": "application/json" });
      res.end('{"error":"not_found"}');
    });
    const wss = new import_websocket_server.default({
      noServer: true,
      maxPayload: LIMITS.lanMessageBytes,
      handleProtocols: (protocols) => protocols.has(WS_SUBPROTOCOL) ? WS_SUBPROTOCOL : false
    });
    httpsServer.on("upgrade", (req, socket, head) => {
      let pathname = "";
      try {
        pathname = new URL(req.url ?? "/", "https://agentbell.invalid").pathname;
      } catch {
        pathname = "";
      }
      const offered = (req.headers["sec-websocket-protocol"] ?? "").split(",").map((item) => item.trim());
      if (pathname !== WS_PATH || !offered.includes(WS_SUBPROTOCOL)) {
        socket.write("HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n");
        socket.destroy();
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => this.attach(ws, req.socket.remoteAddress ?? "unknown"));
    });
    this.server = httpsServer;
    this.wss = wss;
    await new Promise((resolve4, reject) => {
      const onError = (error) => reject(error);
      httpsServer.once("error", onError);
      httpsServer.listen(this.portRequested, this.hostBind, () => {
        httpsServer.off("error", onError);
        resolve4();
      });
    });
    const address = httpsServer.address();
    this.boundPort = typeof address === "object" && address ? address.port : this.portRequested;
    this.logger(`linkd listening on ${this.hostBind}:${this.boundPort} (WSS ${WS_PATH})`);
    return { host: this.lanHost, port: this.boundPort };
  }
  async stop() {
    this.closePairing();
    for (const conn of [...this.connections]) conn.ws.terminate();
    this.connections.clear();
    this.byDevice.clear();
    const wss = this.wss;
    this.wss = null;
    const server = this.server;
    this.server = null;
    if (wss) await new Promise((resolve4) => wss.close(() => resolve4()));
    if (server) await new Promise((resolve4) => server.close(() => resolve4()));
  }
  /**
   * Open a fresh pairing window. Only the QR claim secret is exposed; the
   * manual-code PAKE suite is a separate follow-up in docs/04 and docs/05.
   */
  async openPairing(options = {}) {
    this.closePairing();
    const ttlMs = Math.max(50, Math.floor(options.ttlMs ?? LIMITS.pairWindowMs));
    const pairingId = newPairingId();
    const secret = newClaimSecret();
    const expiresAtMs = this.nowMs() + ttlMs;
    this.store.closePendingPairings();
    this.store.createPairing(pairingId, await sha256HexOfText(secret), expiresAtMs);
    const host = this.store.hostInfo();
    const lanHost = this.lanHost;
    const port = this.boundPort || this.portRequested;
    const params = new URLSearchParams({
      v: "1",
      host_id: host.host_id,
      name: host.name,
      pairing_id: pairingId,
      secret,
      lan: `${lanHost}:${port}`,
      fp: this.certificate.fingerprint,
      ble: this.enableBle ? "1" : "0"
    });
    const window = {
      pairing_id: pairingId,
      secret,
      host_id: host.host_id,
      host_name: host.name,
      expires_at: new Date(expiresAtMs).toISOString(),
      lan_host: lanHost,
      lan_port: port,
      fingerprint: this.certificate.fingerprint,
      qr_payload: `agentbell://pair?${params.toString()}`
    };
    const timer = setTimeout(() => {
      if (this.activePairing?.window.pairing_id === pairingId) this.closePairing();
    }, ttlMs);
    timer.unref();
    this.activePairing = { window, expiresAtMs, timer };
    return window;
  }
  closePairing() {
    const active = this.activePairing;
    this.activePairing = null;
    if (active) clearTimeout(active.timer);
    this.store.closePendingPairings();
  }
  /** Push newly committed host events to every authenticated LAN connection. */
  publish(events) {
    if (events.length === 0) return;
    for (const conn of this.connections) {
      if (!conn.authenticated) continue;
      const fresh = events.filter((event) => event.seq > conn.sentSeq);
      for (const event of fresh) this.sendEvent(conn, event);
      if (fresh.length > 0) conn.sentSeq = fresh[fresh.length - 1].seq;
    }
  }
  /** Revoke a device and close its active connection (CLI unpair). */
  revokeDevice(deviceId) {
    const revoked = this.store.revokeDevice(deviceId);
    const conn = this.byDevice.get(deviceId);
    if (conn) {
      this.byDevice.delete(deviceId);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
    }
    return revoked;
  }
  closeWithCode(conn, code) {
    if (conn.ws.readyState === import_websocket.default.OPEN || conn.ws.readyState === import_websocket.default.CONNECTING) {
      conn.ws.close(code);
    }
  }
  attach(ws, remote) {
    const conn = {
      ws,
      remote,
      authenticated: false,
      deviceId: null,
      sentSeq: 0,
      handshakeTimer: null,
      queue: Promise.resolve()
    };
    this.connections.add(conn);
    conn.handshakeTimer = setTimeout(() => {
      if (!conn.authenticated) ws.close(1008, "handshake timeout");
    }, LIMITS.lanHandshakeTimeoutMs);
    conn.handshakeTimer.unref();
    ws.on("message", (data) => {
      conn.queue = conn.queue.then(() => this.onRawMessage(conn, toUint8Array(data))).catch((error) => {
        this.logger(`message handling failed: ${isProtocolError(error) ? error.code : "INTERNAL"}`);
      });
    });
    const cleanup = () => {
      if (conn.handshakeTimer) clearTimeout(conn.handshakeTimer);
      conn.handshakeTimer = null;
      this.connections.delete(conn);
      if (conn.deviceId && this.byDevice.get(conn.deviceId) === conn) this.byDevice.delete(conn.deviceId);
    };
    ws.on("close", cleanup);
    ws.on("error", cleanup);
  }
  async onRawMessage(conn, bytes) {
    let envelope;
    try {
      envelope = parseEnvelope(bytes, { maxBytes: LIMITS.lanMessageBytes });
    } catch (error) {
      if (isProtocolError(error)) {
        this.sendError(conn, error);
        if (error.code === "UNSUPPORTED_VERSION" || error.code === "PAYLOAD_TOO_LARGE") this.closeWithCode(conn, 1008);
      } else {
        this.sendError(conn, new ProtocolError("BAD_REQUEST", "invalid message"));
      }
      return;
    }
    try {
      await this.route(conn, envelope);
    } catch (error) {
      if (isProtocolError(error)) {
        this.sendError(conn, error, envelope.req_id);
      } else {
        this.logger(`internal message error: ${error instanceof Error ? error.name : "unknown"}`);
        this.sendError(conn, new ProtocolError("INTERNAL", "internal error"), envelope.req_id);
      }
    }
  }
  async route(conn, env) {
    const type = env.type;
    if (type === "hello") {
      await this.handleHello(conn, env);
      return;
    }
    if (!conn.authenticated) {
      if (type === "pair.request") {
        await this.handlePairRequest(conn, env);
        return;
      }
      if (type === "pair.pake" || type === "pair.complete") {
        throw new ProtocolError("PAIR_FAILED", "manual-code pairing is not enabled on this host");
      }
      if (type.startsWith("pair.")) throw new ProtocolError("PAIR_FAILED", "unsupported pairing method");
      if (type === "ping") {
        this.sendPong(conn, env);
        return;
      }
      if (this.activePairing) throw new ProtocolError("PAIRING_REQUIRED", "pairing or hello is required");
      throw new ProtocolError("NOT_AUTHENTICATED", "hello is required before using this connection");
    }
    switch (type) {
      case "snapshot.get":
        await this.handleSnapshotGet(conn, env);
        break;
      case "ack": {
        const payload = env.payload;
        if (conn.deviceId) this.store.ackDevice(conn.deviceId, payload);
        break;
      }
      case "ping":
        this.sendPong(conn, env);
        break;
      case "unpair":
        this.handleUnpair(conn, env);
        break;
      default:
        if (type.startsWith("pair.")) throw new ProtocolError("PAIRING_REQUIRED", "pairing is already complete");
        throw new ProtocolError("BAD_REQUEST", `unexpected message type: ${type}`);
    }
  }
  async handleHello(conn, env) {
    const payload = env.payload;
    if (payload.link !== "lan") throw new ProtocolError("BAD_REQUEST", "link must be lan on this transport");
    const auth = this.store.deviceAuth(payload.device_id);
    if (!auth || auth.revoked_at !== null) {
      const code = auth ? "TOKEN_REVOKED" : "NOT_AUTHENTICATED";
      this.sendError(conn, new ProtocolError(code, auth ? "device token was revoked" : "unknown device"), env.req_id);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
      return;
    }
    const presented = await sha256HexOfText(auth.token_salt + payload.token);
    if (!timingSafeEqual(utf8(presented), utf8(auth.token_hash))) {
      this.sendError(conn, new ProtocolError("NOT_AUTHENTICATED", "invalid device token"), env.req_id);
      this.closeWithCode(conn, CLOSE_CODES.revoked);
      return;
    }
    const existing = this.byDevice.get(payload.device_id);
    if (existing && existing !== conn) {
      existing.authenticated = false;
      this.closeWithCode(existing, CLOSE_CODES.replaced);
    }
    conn.authenticated = true;
    conn.deviceId = payload.device_id;
    if (conn.handshakeTimer) clearTimeout(conn.handshakeTimer);
    conn.handshakeTimer = null;
    this.byDevice.set(payload.device_id, conn);
    this.store.touchDevice(payload.device_id);
    const epoch = this.store.epoch();
    const headSeq = this.store.headSeq();
    this.send(conn, "hello.ok", {
      host: this.store.hostInfo(),
      device_id: payload.device_id,
      epoch,
      head_seq: headSeq,
      server_time: new Date(this.nowMs()).toISOString(),
      policy: this.store.policy(),
      dedupe_ttl_days: LIMITS.defaultDedupeTtlDays,
      ble_enabled: this.enableBle
    }, env.req_id);
    const plan = payload.cursor === void 0 ? null : this.store.planSync(payload.cursor);
    if (plan === null || plan.mode === "resync") {
      this.send(conn, "resync", {
        epoch,
        head_seq: headSeq,
        reason: plan?.resyncReason ?? "CURSOR_TOO_OLD"
      }, env.req_id);
      conn.sentSeq = headSeq;
      return;
    }
    for (const event of plan.events) this.sendEvent(conn, event);
    conn.sentSeq = plan.events.length > 0 ? plan.events[plan.events.length - 1].seq : payload.cursor?.seq ?? headSeq;
  }
  async handlePairRequest(conn, env) {
    const payload = env.payload;
    const active = this.activePairing;
    if (!active || this.nowMs() >= active.expiresAtMs) {
      if (active) this.closePairing();
      throw new ProtocolError("PAIR_WINDOW_CLOSED", "pairing window is closed");
    }
    if (payload.pairing_id !== active.window.pairing_id) {
      throw new ProtocolError("PAIR_FAILED", "pairing request is not valid");
    }
    const record = this.store.getPairing(payload.pairing_id);
    if (!record || record.used_at !== null) throw new ProtocolError("PAIR_FAILED", "pairing request is not valid");
    if (record.attempts >= LIMITS.pairMaxAttempts) {
      this.closePairing();
      throw new ProtocolError("PAIR_LOCKED", "pairing window is locked after too many attempts");
    }
    if (record.expires_at_ms <= this.nowMs()) {
      this.closePairing();
      throw new ProtocolError("PAIR_WINDOW_CLOSED", "pairing window is closed");
    }
    const presented = await sha256HexOfText(payload.secret);
    if (!timingSafeEqual(utf8(presented), utf8(record.secret_hash))) {
      const attempts = this.store.registerPairingFailure(payload.pairing_id);
      if (attempts >= LIMITS.pairMaxAttempts) {
        this.closePairing();
        throw new ProtocolError("PAIR_LOCKED", "pairing window is locked after too many attempts");
      }
      throw new ProtocolError("PAIR_FAILED", "pairing request is not valid");
    }
    if (!this.store.consumePairing(payload.pairing_id, this.nowMs())) {
      throw new ProtocolError("PAIR_FAILED", "pairing request is not valid");
    }
    const deviceId = newDeviceId();
    const token = newDeviceToken();
    const salt = randomHex(16);
    const tokenHash = await sha256HexOfText(salt + token);
    const bleRoot = hexEncode(await deriveBleRoot(token, this.store.hostId, deviceId));
    const device = payload.device;
    this.store.upsertDevice({
      device_id: deviceId,
      name: cleanDeviceName(device.name),
      platform: device.platform,
      app_version: device.app_version,
      token_hash: tokenHash,
      token_salt: salt,
      ble_root: bleRoot
    });
    this.closePairing();
    this.logger(`paired device ${deviceId} (${device.platform})`);
    this.send(conn, "pair.ok", {
      device_id: deviceId,
      token,
      host: this.store.hostInfo(),
      epoch: this.store.epoch(),
      head_seq: this.store.headSeq(),
      policy: this.store.policy(),
      ble_enabled: this.enableBle
    }, env.req_id);
  }
  async handleSnapshotGet(conn, env) {
    const payload = env.payload;
    if (payload.epoch !== this.store.epoch()) {
      throw new ProtocolError("CURSOR_EPOCH_MISMATCH", "snapshot epoch does not match the host");
    }
    if (!Number.isInteger(payload.chunk_bytes) || payload.chunk_bytes < 256) {
      throw new ProtocolError("BAD_REQUEST", "chunk_bytes must be an integer >= 256");
    }
    const built = await this.store.buildSnapshotFor(
      "lan",
      newSnapshotId(),
      new Date(this.nowMs()).toISOString(),
      payload.chunk_bytes
    );
    this.send(conn, "snapshot.begin", built.begin, env.req_id);
    for (const chunk2 of built.chunkPayloads) this.send(conn, "snapshot.chunk", chunk2);
    this.send(conn, "snapshot.end", built.end, env.req_id);
  }
  sendPong(conn, env) {
    this.send(conn, "pong", { host_time: new Date(this.nowMs()).toISOString() }, env.req_id);
  }
  handleUnpair(conn, env) {
    const payload = env.payload;
    if (!conn.deviceId || payload.device_id !== conn.deviceId) {
      throw new ProtocolError("BAD_REQUEST", "device_id must match the authenticated device");
    }
    this.store.revokeDevice(conn.deviceId);
    this.send(conn, "unpair.ok", {}, env.req_id);
    conn.authenticated = false;
    this.closeWithCode(conn, CLOSE_CODES.normal);
  }
  sendEvent(conn, event) {
    this.send(conn, event.type, event.payload);
  }
  send(conn, type, payload, reqId) {
    if (conn.ws.readyState !== import_websocket.default.OPEN) return;
    conn.ws.send(encodeEnvelope(type, payload, reqId));
  }
  sendError(conn, error, reqId) {
    if (conn.ws.readyState !== import_websocket.default.OPEN) return;
    conn.ws.send(errorEnvelope(error.code, error.message, reqId, error.retryAfterMs));
  }
};

// ../dsh/src/config.ts
import { chmodSync as chmodSync2, existsSync as existsSync2, mkdirSync as mkdirSync2, readFileSync as readFileSync2, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { homedir, hostname as hostname2 } from "node:os";
import { join as join2, resolve } from "node:path";
var DEFAULT_CONFIG = {
  connectorName: hostname2().slice(0, 48) || "AgentBell Host",
  lanEnabled: true,
  // BLE advertising is not part of the LAN-first M1 runtime.
  bleEnabled: false,
  listenPort: 47820,
  shareSummary: false,
  notifyOnAborted: false,
  includeDerivedSessions: false
};
function resolveDataDir() {
  const fromEnv = process.env.AGENTBELL_HOME;
  if (fromEnv && fromEnv.trim()) return resolve(fromEnv);
  return join2(homedir(), ".agentbell");
}
function configPath(dataDir) {
  return join2(dataDir, "config.json");
}
function dbPath(dataDir) {
  return join2(dataDir, "host.sqlite");
}
function runtimePath(dataDir) {
  return join2(dataDir, "runtime.json");
}
function logPath(dataDir) {
  return join2(dataDir, "linkd.log");
}
function socketPath(dataDir) {
  if (process.platform === "win32") {
    const digest = createHash("sha256").update(resolve(dataDir)).digest("hex").slice(0, 16);
    return `\\\\.\\pipe\\agentbell-linkd-${digest}`;
  }
  return join2(dataDir, "linkd.sock");
}
function cleanName(value, fallback) {
  if (typeof value !== "string") return fallback;
  const clean = value.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return Array.from(clean).slice(0, 48).join("") || fallback;
}
function cleanPort(value, fallback) {
  const port = typeof value === "number" ? value : Number(value);
  return Number.isInteger(port) && port >= 1024 && port <= 65535 ? port : fallback;
}
function normalizeConfig(input) {
  const raw = input !== null && typeof input === "object" && !Array.isArray(input) ? input : {};
  const config = {
    connectorName: cleanName(raw.connectorName, DEFAULT_CONFIG.connectorName),
    lanEnabled: typeof raw.lanEnabled === "boolean" ? raw.lanEnabled : DEFAULT_CONFIG.lanEnabled,
    bleEnabled: typeof raw.bleEnabled === "boolean" ? raw.bleEnabled : DEFAULT_CONFIG.bleEnabled,
    listenPort: cleanPort(raw.listenPort, DEFAULT_CONFIG.listenPort),
    shareSummary: typeof raw.shareSummary === "boolean" ? raw.shareSummary : DEFAULT_CONFIG.shareSummary,
    notifyOnAborted: typeof raw.notifyOnAborted === "boolean" ? raw.notifyOnAborted : DEFAULT_CONFIG.notifyOnAborted,
    includeDerivedSessions: typeof raw.includeDerivedSessions === "boolean" ? raw.includeDerivedSessions : DEFAULT_CONFIG.includeDerivedSessions
  };
  if (typeof raw.bindHost === "string" && raw.bindHost.trim()) config.bindHost = raw.bindHost.trim();
  return config;
}
function ensureDataDir(dataDir) {
  mkdirSync2(dataDir, { recursive: true, mode: 448 });
  if (process.platform !== "win32") {
    try {
      chmodSync2(dataDir, 448);
    } catch {
    }
  }
}
function loadConfig(dataDir) {
  ensureDataDir(dataDir);
  const path = configPath(dataDir);
  if (!existsSync2(path)) {
    const config = normalizeConfig({});
    saveConfig(dataDir, config);
    return { config, created: true };
  }
  let parsed;
  try {
    parsed = JSON.parse(readFileSync2(path, "utf8"));
  } catch {
    throw new Error(`config file is not valid JSON: ${path}`);
  }
  return { config: normalizeConfig(parsed), created: false };
}
function saveConfig(dataDir, config) {
  ensureDataDir(dataDir);
  const path = configPath(dataDir);
  writeFileSync(path, `${JSON.stringify(config, null, 2)}
`, { mode: 384 });
  if (process.platform !== "win32") {
    try {
      chmodSync2(path, 384);
    } catch {
    }
  }
}

// ../dsh/src/ipc.ts
import { chmodSync as chmodSync3, existsSync as existsSync3, unlinkSync } from "node:fs";
import { createConnection, createServer as createServer2 } from "node:net";
var IpcError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "IpcError";
    this.code = code;
  }
};
var MAX_LINE_BYTES = 8 * 1024 * 1024;
function ipcCall(socketPath3, request, timeoutMs = 5e3) {
  const id = request.id ?? Math.random().toString(36).slice(2);
  const line = `${JSON.stringify({ ...request, id })}
`;
  return new Promise((resolve4, reject) => {
    const socket = createConnection(socketPath3);
    let buffer = "";
    let settled = false;
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      socket.destroy();
      if (error) reject(error);
      else resolve4(value);
    };
    const timer = setTimeout(() => finish(new IpcError("IPC_TIMEOUT", "linkd IPC request timed out")), timeoutMs);
    timer.unref();
    socket.setEncoding("utf8");
    socket.on("connect", () => socket.write(line));
    socket.on("data", (chunk2) => {
      buffer += chunk2;
      const newline = buffer.indexOf("\n");
      if (newline < 0) {
        if (Buffer.byteLength(buffer) > MAX_LINE_BYTES) finish(new IpcError("IPC_TOO_LARGE", "linkd IPC reply is too large"));
        return;
      }
      let response;
      try {
        response = JSON.parse(buffer.slice(0, newline));
      } catch {
        finish(new IpcError("IPC_BAD_REPLY", "linkd IPC reply is not JSON"));
        return;
      }
      if (!response.ok) {
        finish(new IpcError(response.error?.code ?? "IPC_ERROR", response.error?.message ?? "linkd IPC failed"));
      } else {
        finish(null, response.result);
      }
    });
    socket.on("error", (error) => {
      finish(new IpcError(error.code ?? "IPC_UNAVAILABLE", error.message));
    });
    socket.on("close", () => {
      if (!settled) finish(new IpcError("IPC_CLOSED", "linkd closed the IPC connection"));
    });
  });
}
async function startIpcServer(socketPath3, handler) {
  if (process.platform !== "win32" && existsSync3(socketPath3)) unlinkSync(socketPath3);
  const server = createServer2((socket) => {
    socket.setEncoding("utf8");
    let buffer = "";
    socket.on("data", (chunk2) => {
      buffer += chunk2;
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline);
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (!line.trim()) continue;
        void (async () => {
          let request;
          try {
            request = JSON.parse(line);
            if (!request || typeof request.id !== "string" || typeof request.op !== "string") {
              throw new IpcError("IPC_BAD_REQUEST", "IPC request requires id and op");
            }
          } catch (error) {
            const response = {
              id: "",
              ok: false,
              error: { code: "IPC_BAD_REQUEST", message: error instanceof Error ? error.message : "invalid IPC request" }
            };
            socket.write(`${JSON.stringify(response)}
`);
            return;
          }
          try {
            const result = await handler(request);
            socket.write(`${JSON.stringify({ id: request.id, ok: true, result })}
`);
          } catch (error) {
            const code = error instanceof IpcError ? error.code : "IPC_OPERATION_FAILED";
            const message = error instanceof Error ? error.message : "IPC operation failed";
            socket.write(`${JSON.stringify({ id: request.id, ok: false, error: { code, message } })}
`);
          }
        })();
      }
      if (Buffer.byteLength(buffer) > MAX_LINE_BYTES) socket.destroy();
    });
    socket.on("error", () => {
    });
  });
  await new Promise((resolve4, reject) => {
    const onError = (error) => reject(error);
    server.once("error", onError);
    server.listen(socketPath3, () => {
      server.off("error", onError);
      resolve4();
    });
  });
  if (process.platform !== "win32") {
    try {
      chmodSync3(socketPath3, 384);
    } catch {
    }
  }
  return {
    close: () => new Promise((resolve4) => {
      server.close(() => {
        if (process.platform !== "win32" && existsSync3(socketPath3)) {
          try {
            unlinkSync(socketPath3);
          } catch {
          }
        }
        resolve4();
      });
      server.unref();
    })
  };
}

// ../dsh/src/daemon.ts
function safeLog(dataDir) {
  const path = logPath(dataDir);
  return (line) => {
    try {
      appendFileSync(path, `${(/* @__PURE__ */ new Date()).toISOString()} ${line}
`, { mode: 384 });
    } catch {
    }
  };
}
function runtimeFile(dataDir) {
  return runtimePath(dataDir);
}
var LinkdDaemon = class _LinkdDaemon {
  dataDir;
  config;
  store;
  server;
  startedAt;
  log;
  ipcHandle;
  closed = false;
  constructor(args) {
    this.dataDir = args.dataDir;
    this.config = args.config;
    this.store = args.store;
    this.server = args.server;
    this.ipcHandle = args.ipcHandle;
    this.log = args.log;
    this.startedAt = args.startedAt;
  }
  static async start(options) {
    const dataDir = options.dataDir;
    ensureDataDir(dataDir);
    const { config } = loadConfig(dataDir);
    if (options.portOverride !== void 0) config.listenPort = options.portOverride;
    const log = safeLog(dataDir);
    const store = new LinkdStore(dbPath(dataDir), { hostName: config.connectorName, agentVersion: "0.2.0" });
    try {
      store.setHostName(config.connectorName);
      const policyUpdate = store.setPolicy({
        share_summary: config.shareSummary,
        notify_on_aborted: config.notifyOnAborted
      });
      const bindHost = config.bindHost ?? pickLanAddress() ?? "127.0.0.1";
      let server = null;
      let lastError = null;
      const attempts = 20;
      for (let offset = 0; offset < attempts; offset++) {
        const candidatePort = config.lanEnabled ? Math.min(65535, config.listenPort + offset) : 0;
        const serverOptions = {
          store,
          dataDir,
          host: config.lanEnabled ? bindHost : "127.0.0.1",
          port: config.lanEnabled ? candidatePort : 0,
          enableBle: false,
          logger: log
        };
        const candidate = new LinkdServer(serverOptions);
        try {
          await candidate.start();
          server = candidate;
          break;
        } catch (error) {
          lastError = error;
          await candidate.stop().catch(() => {
          });
          if (error.code !== "EADDRINUSE") break;
        }
      }
      if (!server) throw lastError instanceof Error ? lastError : new Error("unable to bind linkd LAN port");
      if (config.lanEnabled && server.port !== config.listenPort) log(`preferred port busy, using ${server.port}`);
      if (policyUpdate.event) server.publish([policyUpdate.event]);
      const sock = socketPath(dataDir);
      if (process.platform !== "win32" && existsSync4(sock)) {
        try {
          await ipcCall(sock, { op: "ping" }, 300);
          throw new Error("another linkd instance is already serving this data directory");
        } catch (error) {
          if (error instanceof Error && error.message.includes("already serving")) throw error;
        }
      }
      let daemonRef = null;
      const ipcHandle = await startIpcServer(sock, async (request) => {
        if (!daemonRef) throw new Error("linkd is still starting");
        return daemonRef.handleIpc(request);
      });
      const startedAt = (/* @__PURE__ */ new Date()).toISOString();
      const daemon = new _LinkdDaemon({
        dataDir,
        config,
        store,
        server,
        ipcHandle,
        log,
        startedAt
      });
      daemonRef = daemon;
      daemon.writeRuntime();
      log(`linkd ready pid=${process.pid} url=${server.wssUrl}`);
      return daemon;
    } catch (error) {
      store.close();
      throw error;
    }
  }
  writeRuntime() {
    const path = runtimeFile(this.dataDir);
    const data = {
      pid: process.pid,
      started_at: this.startedAt,
      socket_path: socketPath(this.dataDir),
      wss_url: this.config.lanEnabled ? this.server.wssUrl : null,
      host_id: this.store.hostId,
      port: this.server.port,
      fingerprint: this.server.fingerprint
    };
    writeFileSync2(path, `${JSON.stringify(data, null, 2)}
`, { mode: 384 });
    if (process.platform !== "win32") {
      try {
        chmodSync4(path, 384);
      } catch {
      }
    }
  }
  async handleIpc(request) {
    switch (request.op) {
      case "ping":
        return { pong: true, pid: process.pid };
      case "status":
        return this.status();
      case "devices":
        return { devices: this.store.listDevices() };
      case "pair.create": {
        const ttlSeconds = typeof request.ttl_seconds === "number" ? request.ttl_seconds : void 0;
        const window = await this.server.openPairing({
          ttlMs: ttlSeconds !== void 0 ? Math.max(10, Math.min(3600, ttlSeconds)) * 1e3 : void 0
        });
        return window;
      }
      case "ingest": {
        const ops = request.ops;
        if (!Array.isArray(ops) || ops.length === 0) throw new Error("ingest requires a non-empty ops array");
        if (ops.length > 500) throw new Error("ingest accepts at most 500 operations");
        const result = this.store.applyOps(ops);
        if (result.applied.length > 0) this.server.publish(result.applied);
        return {
          applied: result.applied.map((event) => ({ seq: event.seq, type: event.type })),
          head_seq: this.store.headSeq()
        };
      }
      case "unpair": {
        const all = request.all === true;
        const deviceId = typeof request.device_id === "string" ? request.device_id : "";
        const targets = all ? this.store.listDevices().filter((device) => device.revoked_at === null).map((device) => device.device_id) : [deviceId];
        if (!all && !deviceId) throw new Error("unpair requires device_id or all=true");
        const removed = [];
        for (const id of targets) {
          if (this.server.revokeDevice(id)) removed.push(id);
        }
        return { removed };
      }
      case "policy.update": {
        const patch = {};
        if (typeof request.shareSummary === "boolean") patch.shareSummary = request.shareSummary;
        if (typeof request.notifyOnAborted === "boolean") patch.notifyOnAborted = request.notifyOnAborted;
        if (typeof request.connectorName === "string") patch.connectorName = request.connectorName;
        const next = { ...this.config, ...patch };
        const policy = this.store.setPolicy({
          share_summary: next.shareSummary,
          notify_on_aborted: next.notifyOnAborted
        });
        if (patch.connectorName !== void 0) this.store.setHostName(next.connectorName);
        saveConfig(this.dataDir, next);
        if (policy.event) this.server.publish([policy.event]);
        return { config: next, policy: this.store.policy(), changed: policy.changed };
      }
      case "shutdown": {
        setTimeout(() => {
          void this.stop();
        }, 25);
        return { stopping: true };
      }
      default:
        throw new Error(`unknown linkd IPC op: ${request.op}`);
    }
  }
  status() {
    const devices = this.store.listDevices();
    const policyEvent = this.store.eventsAfter(Math.max(0, this.store.headSeq() - 20)).filter((e) => e.type === "policy.updated");
    const lastEvent = this.store.eventsAfter(Math.max(0, this.store.headSeq() - 1))[0] ?? null;
    const pairing = this.server.pairing;
    return {
      pid: process.pid,
      started_at: this.startedAt,
      data_dir: this.dataDir,
      socket_path: socketPath(this.dataDir),
      host: { host_id: this.store.hostId, name: this.store.hostName() },
      epoch: this.store.epoch(),
      head_seq: this.store.headSeq(),
      event_count: this.store.eventCount(),
      policy: this.store.policy(),
      lan: {
        enabled: this.config.lanEnabled,
        host: this.config.lanEnabled ? this.server.lanHost : "127.0.0.1",
        port: this.server.port,
        wss_url: this.config.lanEnabled ? this.server.wssUrl : "",
        fingerprint: this.server.fingerprint
      },
      ble_enabled: false,
      devices: {
        paired: devices.filter((device) => device.revoked_at === null).length,
        online: this.server.onlineDeviceIds()
      },
      pending_pairing: pairing ? { pairing_id: pairing.pairing_id, expires_at: pairing.expires_at } : null,
      last_event_at: lastEvent ? lastEvent.createdAt : null,
      config_path: configPath(this.dataDir)
    };
  }
  async stop() {
    if (this.closed) return;
    this.closed = true;
    this.log("linkd stopping");
    await this.ipcHandle.close().catch(() => {
    });
    await this.server.stop().catch(() => {
    });
    this.store.close();
    if (existsSync4(runtimePath(this.dataDir))) {
      try {
        const { unlinkSync: unlinkSync3 } = await import("node:fs");
        unlinkSync3(runtimePath(this.dataDir));
      } catch {
      }
    }
  }
};
async function tryDaemonStatus(socketFile) {
  try {
    return await ipcCall(socketFile, { op: "status" }, 800);
  } catch {
    return null;
  }
}

// src/reducer.ts
var QODER_AGENT = "qoder";
var DEFAULT_SESSION_TITLE = "Qoder \u4F1A\u8BDD";
var STATE_VERSION = 1;
var MAX_STATE_SESSIONS = 80;
var ASK_TOOL_PATTERN = /^(?:AskUserQuestion|ask_user_question|AskFollowupQuestion|ask_followup_question)$/;
var ATTENTION_NOTIFICATIONS = /* @__PURE__ */ new Set([
  "permission_prompt",
  "elicitation_dialog",
  "permission_request"
]);
function emptyQoderState() {
  return { version: STATE_VERSION, sessions: {} };
}
function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function truncateCodePoints(value, limit) {
  return Array.from(value).slice(0, limit).join("");
}
function stripControl(value) {
  return value.replace(/[\u0000-\u001f\u007f]/g, " ");
}
function sanitizeQoderTitle(value) {
  let text = stripControl(value);
  text = text.replace(/```[\s\S]*?(?:```|$)|~~~[\s\S]*?(?:~~~|$)/g, " ");
  text = text.replace(/`[^`]*`/g, " ");
  text = text.replace(/!\[[^\]]*\]\([^)]*\)/g, " ");
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, "$1");
  text = text.replace(/<[^>]*>/g, " ");
  text = text.replace(/https?:\/\/\S+/g, " ");
  text = text.replace(/^\s{0,3}(#{1,6}|>|[-*+]|\d+\.)\s+/gm, "");
  text = text.replace(/[*_~]+/g, "");
  text = text.replace(/\s+/g, " ").trim();
  return truncateCodePoints(text, LIMITS.title);
}
async function qoderSessionId(rawSessionId) {
  return `ses_${(await sha256HexOfText(`qoder:${rawSessionId}`)).slice(0, 32)}`;
}
function viewOf(entry) {
  return {
    session_id: entry.session_id,
    title: entry.title,
    agent: QODER_AGENT,
    origin: "user",
    state: entry.state,
    turn: entry.turn,
    started_at: entry.started_at,
    last_activity_at: entry.last_activity_at,
    activity: null,
    parent_session_id: null
  };
}
function eventKey(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
function isTerminal(state) {
  return state === "idle" || state === "error";
}
function cloneState(state) {
  return { ...state.sessions };
}
function pruneSessions(sessions) {
  const entries = Object.values(sessions);
  if (entries.length <= MAX_STATE_SESSIONS) return;
  const removable = entries.filter((entry) => isTerminal(entry.state)).sort((a, b) => Date.parse(a.last_activity_at) - Date.parse(b.last_activity_at));
  for (const entry of removable) {
    if (Object.keys(sessions).length <= MAX_STATE_SESSIONS) break;
    delete sessions[entry.raw_id];
  }
}
async function endTurn(state, entry, result, nextState, hostId, nowMs) {
  const occurredAt = new Date(nowMs).toISOString();
  const startedAtMs = entry.started_at === null ? Number.NaN : Date.parse(entry.started_at);
  const durationMs = Number.isFinite(startedAtMs) ? Math.max(0, nowMs - startedAtMs) : null;
  const ended = {
    ...entry,
    state: nextState,
    started_at: null,
    last_activity_at: occurredAt
  };
  const sessions = cloneState(state);
  sessions[entry.raw_id] = ended;
  const next = { version: STATE_VERSION, sessions };
  const record = {
    event_id: await computeEventId(hostId, entry.session_id, entry.turn),
    host_id: hostId,
    session_id: entry.session_id,
    session_title: entry.title,
    agent: QODER_AGENT,
    turn: entry.turn,
    result,
    occurred_at: occurredAt,
    duration_ms: durationMs,
    summary: null
  };
  return {
    state: next,
    ops: [
      { kind: "session.upsert", session: viewOf(ended) },
      { kind: "turn.ended", record }
    ]
  };
}
function updateEntry(state, entry, patch, emitOps) {
  const updated = { ...entry, ...patch };
  const sessions = cloneState(state);
  sessions[updated.raw_id] = updated;
  const next = { version: STATE_VERSION, sessions };
  return {
    state: next,
    ops: emitOps ? [{ kind: "session.upsert", session: viewOf(updated) }] : []
  };
}
async function applyQoderHook(state, input, context, eventNameOverride) {
  const rawId = typeof input.session_id === "string" ? input.session_id.trim() : "";
  const event = eventKey(eventNameOverride ?? input.hook_event_name);
  if (!rawId || !event) return { state, ops: [] };
  const nowMs = context.nowMs ?? Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const previous = state.sessions[rawId];
  switch (event) {
    case "userpromptsubmit": {
      if (previous && !isTerminal(previous.state)) {
      }
      const promptTitle = sanitizeQoderTitle(typeof input.prompt === "string" ? input.prompt : "");
      const keepTitle = Boolean(previous?.title_from_prompt);
      const title = keepTitle && previous ? previous.title : promptTitle || previous?.title || DEFAULT_SESSION_TITLE;
      const titleFromPrompt = keepTitle || promptTitle.length > 0;
      const sessionId = previous?.session_id ?? await qoderSessionId(rawId);
      const entry = {
        raw_id: rawId,
        session_id: sessionId,
        title,
        title_from_prompt: titleFromPrompt,
        turn: (previous?.turn ?? 0) + 1,
        state: "running",
        started_at: nowIso,
        last_activity_at: nowIso
      };
      const sessions = cloneState(state);
      sessions[rawId] = entry;
      pruneSessions(sessions);
      return {
        state: { version: STATE_VERSION, sessions },
        ops: [{ kind: "session.upsert", session: viewOf(entry) }]
      };
    }
    case "permissionrequest":
      if (!previous || previous.state !== "running") return { state, ops: [] };
      return updateEntry(state, previous, { state: "waiting_input", last_activity_at: nowIso }, true);
    case "pretooluse": {
      const toolName = typeof input.tool_name === "string" ? input.tool_name.trim() : "";
      if (!ASK_TOOL_PATTERN.test(toolName)) return { state, ops: [] };
      if (!previous || previous.state !== "running") return { state, ops: [] };
      return updateEntry(state, previous, { state: "waiting_input", last_activity_at: nowIso }, true);
    }
    case "notification": {
      const notificationType = typeof input.notification_type === "string" ? input.notification_type : "";
      if (!ATTENTION_NOTIFICATIONS.has(notificationType)) return { state, ops: [] };
      if (!previous || previous.state !== "running") return { state, ops: [] };
      return updateEntry(state, previous, { state: "waiting_input", last_activity_at: nowIso }, true);
    }
    case "posttooluse":
    case "posttoolusefailure":
    case "permissiondenied":
      if (!previous || previous.state !== "waiting_input") return { state, ops: [] };
      return updateEntry(state, previous, { state: "running", last_activity_at: nowIso }, true);
    case "stop":
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, "completed", "idle", context.hostId, nowMs);
    case "stopfailure":
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, "failed", "error", context.hostId, nowMs);
    case "sessionend":
      if (!previous || isTerminal(previous.state)) return { state, ops: [] };
      return endTurn(state, previous, "cancelled", "idle", context.hostId, nowMs);
    default:
      return { state, ops: [] };
  }
}
var VALID_STATES = /* @__PURE__ */ new Set(["running", "waiting_input", "idle", "error"]);
function normalizeQoderState(value) {
  const empty = emptyQoderState();
  if (!isRecord(value) || !isRecord(value.sessions)) return empty;
  const sessions = {};
  for (const [rawId, candidate] of Object.entries(value.sessions)) {
    if (!isRecord(candidate)) continue;
    if (typeof candidate.session_id !== "string" || typeof candidate.title !== "string" || typeof candidate.state !== "string" || !VALID_STATES.has(candidate.state) || typeof candidate.turn !== "number" || !Number.isInteger(candidate.turn) || candidate.turn < 0 || typeof candidate.last_activity_at !== "string" || !Number.isFinite(Date.parse(candidate.last_activity_at))) {
      continue;
    }
    const startedAt = typeof candidate.started_at === "string" ? candidate.started_at : null;
    sessions[rawId] = {
      raw_id: rawId,
      session_id: candidate.session_id,
      title: truncateCodePoints(candidate.title || DEFAULT_SESSION_TITLE, LIMITS.title),
      title_from_prompt: candidate.title_from_prompt === true,
      turn: candidate.turn,
      state: candidate.state,
      started_at: startedAt && Number.isFinite(Date.parse(startedAt)) ? startedAt : null,
      last_activity_at: candidate.last_activity_at
    };
  }
  return { version: STATE_VERSION, sessions };
}

// src/pairing.ts
import { fileURLToPath as fileURLToPath2 } from "node:url";
import { existsSync as existsSync6 } from "node:fs";
import { resolve as resolve3 } from "node:path";

// ../dsh/src/host.ts
import { existsSync as existsSync5, mkdirSync as mkdirSync4 } from "node:fs";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { resolve as resolve2 } from "node:path";
function cliEntryCandidates() {
  const candidates = [];
  if (process.env.AGENTBELL_CLI_ENTRY) candidates.push(process.env.AGENTBELL_CLI_ENTRY);
  try {
    candidates.push(fileURLToPath(new URL("./bin/agentbell-dsh.mjs", import.meta.url)));
  } catch {
  }
  try {
    candidates.push(fileURLToPath(new URL("../bin/agentbell-dsh.mjs", import.meta.url)));
  } catch {
  }
  try {
    candidates.push(fileURLToPath(new URL("./cli.ts", import.meta.url)));
  } catch {
  }
  return candidates;
}
function resolveCliEntry(override) {
  const candidates = override ? [override, ...cliEntryCandidates()] : cliEntryCandidates();
  for (const candidate of candidates) {
    if (existsSync5(candidate)) return resolve2(candidate);
  }
  throw new Error(
    `agentbell CLI entry not found (tried ${candidates.join(", ")}); set AGENTBELL_CLI_ENTRY`
  );
}
function sleep(ms) {
  return new Promise((resolveTimer) => {
    setTimeout(resolveTimer, ms);
  });
}
async function daemonStatus(dataDir = resolveDataDir()) {
  return tryDaemonStatus(socketPath(dataDir));
}
async function ensureDaemon(options = {}) {
  const dataDir = resolve2(options.dataDir ?? resolveDataDir());
  mkdirSync4(dataDir, { recursive: true, mode: 448 });
  const current = await daemonStatus(dataDir);
  if (current) return current;
  const cliEntry = resolveCliEntry(options.cliEntry);
  const args = cliEntry.endsWith(".ts") ? ["--experimental-strip-types", cliEntry, "serve"] : [cliEntry, "serve"];
  const child = spawn(process.execPath, args, {
    env: { ...process.env, AGENTBELL_HOME: dataDir },
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });
  let exited = null;
  let spawnError = null;
  child.once("error", (error) => {
    spawnError = error;
  });
  child.once("exit", (code) => {
    exited = code;
  });
  child.unref();
  const deadline = Date.now() + (options.timeoutMs ?? 12e3);
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    const status = await daemonStatus(dataDir);
    if (status) return status;
    if (exited !== null) {
      throw new Error(`linkd exited before becoming ready (entry ${cliEntry}, code ${exited})`);
    }
    await sleep(150);
  }
  throw new Error(`linkd did not become ready within ${options.timeoutMs ?? 12e3}ms (entry ${cliEntry})`);
}

// src/pairing.ts
function qoderCliEntry() {
  const override = process.env.AGENTBELL_QODER_CLI_ENTRY;
  if (override && override.trim()) {
    const path = resolve3(override);
    if (existsSync6(path)) return path;
  }
  const self = fileURLToPath2(import.meta.url);
  if (self.endsWith(".ts")) return fileURLToPath2(new URL("./cli.ts", import.meta.url));
  return self;
}
async function ensureSharedHost(dataDir = resolveDataDir(), options = {}) {
  return ensureDaemon({
    dataDir,
    cliEntry: options.cliEntry ?? qoderCliEntry(),
    timeoutMs: options.timeoutMs ?? 5e3
  });
}
async function currentHostStatus(dataDir = resolveDataDir()) {
  return tryDaemonStatus(socketPath(dataDir));
}
async function createPairingWindow(options = {}) {
  const dataDir = options.dataDir ?? resolveDataDir();
  const status = await ensureSharedHost(dataDir, options.cliEntry ? { cliEntry: options.cliEntry } : {});
  if (!status.lan.enabled || !status.lan.wss_url) {
    throw new Error("LAN \u76D1\u542C\u672A\u542F\u7528\uFF1B\u8BF7\u68C0\u67E5 ~/.agentbell/config.json \u4E2D\u7684 lanEnabled");
  }
  const request = { op: "pair.create" };
  if (options.ttlSeconds !== void 0) {
    const ttl = Math.floor(options.ttlSeconds);
    if (!Number.isFinite(ttl)) throw new Error("ttlSeconds must be a finite number");
    request.ttl_seconds = Math.max(10, Math.min(3600, ttl));
  }
  const window = await ipcCall(socketPath(dataDir), request, 5e3);
  if (!window) throw new Error("linkd \u672A\u8FD4\u56DE\u914D\u5BF9\u7A97\u53E3");
  return window;
}
function statusSummary(status) {
  const lines = [
    `\u4E3B\u673A\uFF1A${status.host.name}\uFF08${status.host.host_id}\uFF09`,
    `linkd\uFF1A\u8FD0\u884C\u4E2D\uFF0Cpid ${status.pid}`,
    `LAN\uFF1A${status.lan.enabled ? status.lan.wss_url : "\u672A\u542F\u7528"}`,
    `\u5DF2\u914D\u5BF9\u8BBE\u5907\uFF1A${status.devices.paired} \u53F0\uFF0C\u5728\u7EBF ${status.devices.online.length} \u53F0`,
    `\u4E8B\u4EF6\u65E5\u5FD7\uFF1A${status.event_count} \u6761\uFF0C\u6E38\u6807 ${status.head_seq}`,
    `\u914D\u5BF9\u7A97\u53E3\uFF1A${status.pending_pairing ? `\u6709\u6548\u81F3 ${new Date(status.pending_pairing.expires_at).toLocaleString()}` : "\u672A\u6253\u5F00"}`,
    `\u6570\u636E\u76EE\u5F55\uFF1A${status.data_dir}`
  ];
  return lines.join("\n");
}

// src/state.ts
import {
  appendFileSync as appendFileSync2,
  chmodSync as chmodSync5,
  closeSync,
  existsSync as existsSync7,
  mkdirSync as mkdirSync5,
  openSync,
  readFileSync as readFileSync3,
  renameSync,
  statSync,
  unlinkSync as unlinkSync2,
  writeFileSync as writeFileSync3,
  writeSync
} from "node:fs";
import { join as join3 } from "node:path";
var QODER_STATE_FILE = "qoder-state.json";
var QODER_LOG_FILE = "qoder-plugin.log";
var LOCK_FILE = "qoder-state.lock";
var LOCK_STALE_MS = 2e4;
function sleep2(ms) {
  return new Promise((resolve4) => setTimeout(resolve4, ms));
}
function qoderStatePath(dataDir) {
  return join3(dataDir, QODER_STATE_FILE);
}
function qoderLogPath(dataDir) {
  return join3(dataDir, QODER_LOG_FILE);
}
function logQoder(dataDir, message) {
  try {
    mkdirSync5(dataDir, { recursive: true, mode: 448 });
    const path = qoderLogPath(dataDir);
    if (existsSync7(path)) {
      const stat = statSync(path);
      if (stat.size > 512 * 1024) {
        try {
          renameSync(path, `${path}.1`);
        } catch {
        }
      }
    }
    appendFileSync2(path, `${(/* @__PURE__ */ new Date()).toISOString()} ${message.replace(/\s+/g, " ").slice(0, 500)}
`, {
      mode: 384
    });
  } catch {
  }
}
function loadQoderState(dataDir) {
  const path = qoderStatePath(dataDir);
  if (!existsSync7(path)) return emptyQoderState();
  try {
    const parsed = JSON.parse(readFileSync3(path, "utf8"));
    return normalizeQoderState(parsed);
  } catch (error) {
    logQoder(dataDir, `state read failed: ${error instanceof Error ? error.message : "invalid JSON"}`);
    return emptyQoderState();
  }
}
function saveQoderState(dataDir, state) {
  mkdirSync5(dataDir, { recursive: true, mode: 448 });
  const path = qoderStatePath(dataDir);
  const temp = join3(dataDir, `.${QODER_STATE_FILE}.${process.pid}.tmp`);
  writeFileSync3(temp, `${JSON.stringify(state, null, 2)}
`, { mode: 384 });
  try {
    renameSync(temp, path);
  } catch (error) {
    try {
      unlinkSync2(temp);
    } catch {
    }
    throw error;
  }
  if (process.platform !== "win32") {
    try {
      chmodSync5(path, 384);
    } catch {
    }
  }
}
async function withQoderStateLock(dataDir, task, timeoutMs = 9e3) {
  mkdirSync5(dataDir, { recursive: true, mode: 448 });
  const lockPath = join3(dataDir, LOCK_FILE);
  const deadline = Date.now() + timeoutMs;
  for (; ; ) {
    try {
      const fd = openSync(lockPath, "wx", 384);
      try {
        writeSync(fd, JSON.stringify({ pid: process.pid, at: Date.now() }));
      } finally {
        closeSync(fd);
      }
      break;
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      try {
        if (Date.now() - statSync(lockPath).mtimeMs > LOCK_STALE_MS) {
          unlinkSync2(lockPath);
          continue;
        }
      } catch {
        continue;
      }
      if (Date.now() >= deadline) throw new Error("qoder state lock timed out");
      await sleep2(25);
    }
  }
  try {
    return await task();
  } finally {
    try {
      unlinkSync2(lockPath);
    } catch {
    }
  }
}

// src/hook.ts
var RELEVANT_EVENTS = /* @__PURE__ */ new Set([
  "userpromptsubmit",
  "permissionrequest",
  "pretooluse",
  "posttooluse",
  "posttoolusefailure",
  "permissiondenied",
  "notification",
  "stop",
  "stopfailure",
  "sessionend"
]);
function eventKey2(value) {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}
async function processQoderHook(input, options = {}) {
  const rawSessionId = typeof input.session_id === "string" ? input.session_id.trim() : "";
  const event = eventKey2(options.eventName ?? input.hook_event_name);
  if (!rawSessionId || !RELEVANT_EVENTS.has(event)) return { status: "skipped", ops: 0 };
  const dataDir = options.dataDir ?? resolveDataDir();
  return withQoderStateLock(dataDir, async () => {
    const state = loadQoderState(dataDir);
    const cliEntry = options.cliEntry ?? qoderCliEntry();
    const ensure = options.ensure ?? ((request) => ensureSharedHost(request.dataDir, request));
    const nowMs = options.nowMs ?? Date.now();
    let transition = await applyQoderHook(state, input, { hostId: "", nowMs }, options.eventName);
    const needsHostId = transition.ops.some((op) => op.kind === "turn.ended");
    if (needsHostId) {
      const status = await ensure({ dataDir, cliEntry, timeoutMs: 5e3 });
      transition = await applyQoderHook(state, input, { hostId: status.host.host_id, nowMs }, options.eventName);
    }
    if (transition.ops.length === 0) return { status: "noop", ops: 0 };
    if (!needsHostId) await ensure({ dataDir, cliEntry, timeoutMs: 5e3 });
    const ingest = options.ingest ?? (async (dir, ops) => {
      await ipcCall(socketPath(dir), { op: "ingest", ops }, 4e3);
    });
    try {
      await ingest(dataDir, transition.ops);
    } catch {
      if (needsHostId) await ensure({ dataDir, cliEntry, timeoutMs: 5e3 });
      else await ensure({ dataDir, cliEntry, timeoutMs: 5e3 });
      await ingest(dataDir, transition.ops);
    }
    saveQoderState(dataDir, transition.state);
    const shortId = transition.ops[0]?.kind === "session.upsert" ? transition.ops[0].session.session_id.slice(-8) : "........";
    logQoder(dataDir, `hook ${event} ops=${transition.ops.length} session=\u2026${shortId}`);
    return { status: "ingested", ops: transition.ops.length };
  });
}
async function readStdinText(stream = process.stdin, maxBytes = 2 * 1024 * 1024) {
  const chunks = [];
  let total = 0;
  for await (const chunk2 of stream) {
    const buffer = Buffer.isBuffer(chunk2) ? chunk2 : Buffer.from(String(chunk2));
    total += buffer.length;
    if (total > maxBytes) throw new Error("hook stdin exceeded 2 MiB");
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString("utf8");
}
function parseHookInput(text) {
  const trimmed = text.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}
async function runHookFromStdin(eventName) {
  const dataDir = process.env.AGENTBELL_HOME?.trim() || resolveDataDir();
  try {
    const input = parseHookInput(await readStdinText());
    if (!input) {
      logQoder(dataDir, `hook ${eventName ?? "unknown"} ignored invalid JSON input`);
      return;
    }
    const result = await processQoderHook(input, {
      dataDir,
      ...eventName ? { eventName } : {}
    });
    if (result.status === "skipped") return;
  } catch (error) {
    logQoder(dataDir, `hook ${eventName ?? "unknown"} failed: ${error instanceof Error ? error.message : String(error)}`);
  }
}

// src/mcp.ts
import { mkdirSync as mkdirSync6, writeFileSync as writeFileSync4 } from "node:fs";
import { join as join4 } from "node:path";

// src/qr.ts
import { deflateSync } from "node:zlib";

// ../../node_modules/.pnpm/qrcode-generator@2.0.4/node_modules/qrcode-generator/dist/qrcode.mjs
var qrcode = function(typeNumber, errorCorrectionLevel) {
  const PAD0 = 236;
  const PAD1 = 17;
  let _typeNumber = typeNumber;
  const _errorCorrectionLevel = QRErrorCorrectionLevel[errorCorrectionLevel];
  let _modules = null;
  let _moduleCount = 0;
  let _dataCache = null;
  const _dataList = [];
  const _this = {};
  const makeImpl = function(test, maskPattern) {
    _moduleCount = _typeNumber * 4 + 17;
    _modules = (function(moduleCount) {
      const modules = new Array(moduleCount);
      for (let row = 0; row < moduleCount; row += 1) {
        modules[row] = new Array(moduleCount);
        for (let col = 0; col < moduleCount; col += 1) {
          modules[row][col] = null;
        }
      }
      return modules;
    })(_moduleCount);
    setupPositionProbePattern(0, 0);
    setupPositionProbePattern(_moduleCount - 7, 0);
    setupPositionProbePattern(0, _moduleCount - 7);
    setupPositionAdjustPattern();
    setupTimingPattern();
    setupTypeInfo(test, maskPattern);
    if (_typeNumber >= 7) {
      setupTypeNumber(test);
    }
    if (_dataCache == null) {
      _dataCache = createData(_typeNumber, _errorCorrectionLevel, _dataList);
    }
    mapData(_dataCache, maskPattern);
  };
  const setupPositionProbePattern = function(row, col) {
    for (let r = -1; r <= 7; r += 1) {
      if (row + r <= -1 || _moduleCount <= row + r) continue;
      for (let c = -1; c <= 7; c += 1) {
        if (col + c <= -1 || _moduleCount <= col + c) continue;
        if (0 <= r && r <= 6 && (c == 0 || c == 6) || 0 <= c && c <= 6 && (r == 0 || r == 6) || 2 <= r && r <= 4 && 2 <= c && c <= 4) {
          _modules[row + r][col + c] = true;
        } else {
          _modules[row + r][col + c] = false;
        }
      }
    }
  };
  const getBestMaskPattern = function() {
    let minLostPoint = 0;
    let pattern = 0;
    for (let i = 0; i < 8; i += 1) {
      makeImpl(true, i);
      const lostPoint = QRUtil.getLostPoint(_this);
      if (i == 0 || minLostPoint > lostPoint) {
        minLostPoint = lostPoint;
        pattern = i;
      }
    }
    return pattern;
  };
  const setupTimingPattern = function() {
    for (let r = 8; r < _moduleCount - 8; r += 1) {
      if (_modules[r][6] != null) {
        continue;
      }
      _modules[r][6] = r % 2 == 0;
    }
    for (let c = 8; c < _moduleCount - 8; c += 1) {
      if (_modules[6][c] != null) {
        continue;
      }
      _modules[6][c] = c % 2 == 0;
    }
  };
  const setupPositionAdjustPattern = function() {
    const pos = QRUtil.getPatternPosition(_typeNumber);
    for (let i = 0; i < pos.length; i += 1) {
      for (let j = 0; j < pos.length; j += 1) {
        const row = pos[i];
        const col = pos[j];
        if (_modules[row][col] != null) {
          continue;
        }
        for (let r = -2; r <= 2; r += 1) {
          for (let c = -2; c <= 2; c += 1) {
            if (r == -2 || r == 2 || c == -2 || c == 2 || r == 0 && c == 0) {
              _modules[row + r][col + c] = true;
            } else {
              _modules[row + r][col + c] = false;
            }
          }
        }
      }
    }
  };
  const setupTypeNumber = function(test) {
    const bits = QRUtil.getBCHTypeNumber(_typeNumber);
    for (let i = 0; i < 18; i += 1) {
      const mod = !test && (bits >> i & 1) == 1;
      _modules[Math.floor(i / 3)][i % 3 + _moduleCount - 8 - 3] = mod;
    }
    for (let i = 0; i < 18; i += 1) {
      const mod = !test && (bits >> i & 1) == 1;
      _modules[i % 3 + _moduleCount - 8 - 3][Math.floor(i / 3)] = mod;
    }
  };
  const setupTypeInfo = function(test, maskPattern) {
    const data = _errorCorrectionLevel << 3 | maskPattern;
    const bits = QRUtil.getBCHTypeInfo(data);
    for (let i = 0; i < 15; i += 1) {
      const mod = !test && (bits >> i & 1) == 1;
      if (i < 6) {
        _modules[i][8] = mod;
      } else if (i < 8) {
        _modules[i + 1][8] = mod;
      } else {
        _modules[_moduleCount - 15 + i][8] = mod;
      }
    }
    for (let i = 0; i < 15; i += 1) {
      const mod = !test && (bits >> i & 1) == 1;
      if (i < 8) {
        _modules[8][_moduleCount - i - 1] = mod;
      } else if (i < 9) {
        _modules[8][15 - i - 1 + 1] = mod;
      } else {
        _modules[8][15 - i - 1] = mod;
      }
    }
    _modules[_moduleCount - 8][8] = !test;
  };
  const mapData = function(data, maskPattern) {
    let inc = -1;
    let row = _moduleCount - 1;
    let bitIndex = 7;
    let byteIndex = 0;
    const maskFunc = QRUtil.getMaskFunction(maskPattern);
    for (let col = _moduleCount - 1; col > 0; col -= 2) {
      if (col == 6) col -= 1;
      while (true) {
        for (let c = 0; c < 2; c += 1) {
          if (_modules[row][col - c] == null) {
            let dark = false;
            if (byteIndex < data.length) {
              dark = (data[byteIndex] >>> bitIndex & 1) == 1;
            }
            const mask = maskFunc(row, col - c);
            if (mask) {
              dark = !dark;
            }
            _modules[row][col - c] = dark;
            bitIndex -= 1;
            if (bitIndex == -1) {
              byteIndex += 1;
              bitIndex = 7;
            }
          }
        }
        row += inc;
        if (row < 0 || _moduleCount <= row) {
          row -= inc;
          inc = -inc;
          break;
        }
      }
    }
  };
  const createBytes = function(buffer, rsBlocks) {
    let offset = 0;
    let maxDcCount = 0;
    let maxEcCount = 0;
    const dcdata = new Array(rsBlocks.length);
    const ecdata = new Array(rsBlocks.length);
    for (let r = 0; r < rsBlocks.length; r += 1) {
      const dcCount = rsBlocks[r].dataCount;
      const ecCount = rsBlocks[r].totalCount - dcCount;
      maxDcCount = Math.max(maxDcCount, dcCount);
      maxEcCount = Math.max(maxEcCount, ecCount);
      dcdata[r] = new Array(dcCount);
      for (let i = 0; i < dcdata[r].length; i += 1) {
        dcdata[r][i] = 255 & buffer.getBuffer()[i + offset];
      }
      offset += dcCount;
      const rsPoly = QRUtil.getErrorCorrectPolynomial(ecCount);
      const rawPoly = qrPolynomial(dcdata[r], rsPoly.getLength() - 1);
      const modPoly = rawPoly.mod(rsPoly);
      ecdata[r] = new Array(rsPoly.getLength() - 1);
      for (let i = 0; i < ecdata[r].length; i += 1) {
        const modIndex = i + modPoly.getLength() - ecdata[r].length;
        ecdata[r][i] = modIndex >= 0 ? modPoly.getAt(modIndex) : 0;
      }
    }
    let totalCodeCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalCodeCount += rsBlocks[i].totalCount;
    }
    const data = new Array(totalCodeCount);
    let index = 0;
    for (let i = 0; i < maxDcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < dcdata[r].length) {
          data[index] = dcdata[r][i];
          index += 1;
        }
      }
    }
    for (let i = 0; i < maxEcCount; i += 1) {
      for (let r = 0; r < rsBlocks.length; r += 1) {
        if (i < ecdata[r].length) {
          data[index] = ecdata[r][i];
          index += 1;
        }
      }
    }
    return data;
  };
  const createData = function(typeNumber2, errorCorrectionLevel2, dataList) {
    const rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, errorCorrectionLevel2);
    const buffer = qrBitBuffer();
    for (let i = 0; i < dataList.length; i += 1) {
      const data = dataList[i];
      buffer.put(data.getMode(), 4);
      buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
      data.write(buffer);
    }
    let totalDataCount = 0;
    for (let i = 0; i < rsBlocks.length; i += 1) {
      totalDataCount += rsBlocks[i].dataCount;
    }
    if (buffer.getLengthInBits() > totalDataCount * 8) {
      throw "code length overflow. (" + buffer.getLengthInBits() + ">" + totalDataCount * 8 + ")";
    }
    if (buffer.getLengthInBits() + 4 <= totalDataCount * 8) {
      buffer.put(0, 4);
    }
    while (buffer.getLengthInBits() % 8 != 0) {
      buffer.putBit(false);
    }
    while (true) {
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD0, 8);
      if (buffer.getLengthInBits() >= totalDataCount * 8) {
        break;
      }
      buffer.put(PAD1, 8);
    }
    return createBytes(buffer, rsBlocks);
  };
  _this.addData = function(data, mode) {
    mode = mode || "Byte";
    let newData = null;
    switch (mode) {
      case "Numeric":
        newData = qrNumber(data);
        break;
      case "Alphanumeric":
        newData = qrAlphaNum(data);
        break;
      case "Byte":
        newData = qr8BitByte(data);
        break;
      case "Kanji":
        newData = qrKanji(data);
        break;
      default:
        throw "mode:" + mode;
    }
    _dataList.push(newData);
    _dataCache = null;
  };
  _this.isDark = function(row, col) {
    if (row < 0 || _moduleCount <= row || col < 0 || _moduleCount <= col) {
      throw row + "," + col;
    }
    return _modules[row][col];
  };
  _this.getModuleCount = function() {
    return _moduleCount;
  };
  _this.make = function() {
    if (_typeNumber < 1) {
      let typeNumber2 = 1;
      for (; typeNumber2 < 40; typeNumber2++) {
        const rsBlocks = QRRSBlock.getRSBlocks(typeNumber2, _errorCorrectionLevel);
        const buffer = qrBitBuffer();
        for (let i = 0; i < _dataList.length; i++) {
          const data = _dataList[i];
          buffer.put(data.getMode(), 4);
          buffer.put(data.getLength(), QRUtil.getLengthInBits(data.getMode(), typeNumber2));
          data.write(buffer);
        }
        let totalDataCount = 0;
        for (let i = 0; i < rsBlocks.length; i++) {
          totalDataCount += rsBlocks[i].dataCount;
        }
        if (buffer.getLengthInBits() <= totalDataCount * 8) {
          break;
        }
      }
      _typeNumber = typeNumber2;
    }
    makeImpl(false, getBestMaskPattern());
  };
  _this.createTableTag = function(cellSize, margin) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    let qrHtml = "";
    qrHtml += '<table style="';
    qrHtml += " border-width: 0px; border-style: none;";
    qrHtml += " border-collapse: collapse;";
    qrHtml += " padding: 0px; margin: " + margin + "px;";
    qrHtml += '">';
    qrHtml += "<tbody>";
    for (let r = 0; r < _this.getModuleCount(); r += 1) {
      qrHtml += "<tr>";
      for (let c = 0; c < _this.getModuleCount(); c += 1) {
        qrHtml += '<td style="';
        qrHtml += " border-width: 0px; border-style: none;";
        qrHtml += " border-collapse: collapse;";
        qrHtml += " padding: 0px; margin: 0px;";
        qrHtml += " width: " + cellSize + "px;";
        qrHtml += " height: " + cellSize + "px;";
        qrHtml += " background-color: ";
        qrHtml += _this.isDark(r, c) ? "#000000" : "#ffffff";
        qrHtml += ";";
        qrHtml += '"/>';
      }
      qrHtml += "</tr>";
    }
    qrHtml += "</tbody>";
    qrHtml += "</table>";
    return qrHtml;
  };
  _this.createSvgTag = function(cellSize, margin, alt, title) {
    let opts = {};
    if (typeof arguments[0] == "object") {
      opts = arguments[0];
      cellSize = opts.cellSize;
      margin = opts.margin;
      alt = opts.alt;
      title = opts.title;
    }
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    alt = typeof alt === "string" ? { text: alt } : alt || {};
    alt.text = alt.text || null;
    alt.id = alt.text ? alt.id || "qrcode-description" : null;
    title = typeof title === "string" ? { text: title } : title || {};
    title.text = title.text || null;
    title.id = title.text ? title.id || "qrcode-title" : null;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    let c, mc, r, mr, qrSvg = "", rect;
    rect = "l" + cellSize + ",0 0," + cellSize + " -" + cellSize + ",0 0,-" + cellSize + "z ";
    qrSvg += '<svg version="1.1" xmlns="http://www.w3.org/2000/svg"';
    qrSvg += !opts.scalable ? ' width="' + size + 'px" height="' + size + 'px"' : "";
    qrSvg += ' viewBox="0 0 ' + size + " " + size + '" ';
    qrSvg += ' preserveAspectRatio="xMinYMin meet"';
    qrSvg += title.text || alt.text ? ' role="img" aria-labelledby="' + escapeXml([title.id, alt.id].join(" ").trim()) + '"' : "";
    qrSvg += ">";
    qrSvg += title.text ? '<title id="' + escapeXml(title.id) + '">' + escapeXml(title.text) + "</title>" : "";
    qrSvg += alt.text ? '<description id="' + escapeXml(alt.id) + '">' + escapeXml(alt.text) + "</description>" : "";
    qrSvg += '<rect width="100%" height="100%" fill="white" cx="0" cy="0"/>';
    qrSvg += '<path d="';
    for (r = 0; r < _this.getModuleCount(); r += 1) {
      mr = r * cellSize + margin;
      for (c = 0; c < _this.getModuleCount(); c += 1) {
        if (_this.isDark(r, c)) {
          mc = c * cellSize + margin;
          qrSvg += "M" + mc + "," + mr + rect;
        }
      }
    }
    qrSvg += '" stroke="transparent" fill="black"/>';
    qrSvg += "</svg>";
    return qrSvg;
  };
  _this.createDataURL = function(cellSize, margin) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    return createDataURL(size, size, function(x, y) {
      if (min <= x && x < max && min <= y && y < max) {
        const c = Math.floor((x - min) / cellSize);
        const r = Math.floor((y - min) / cellSize);
        return _this.isDark(r, c) ? 0 : 1;
      } else {
        return 1;
      }
    });
  };
  _this.createImgTag = function(cellSize, margin, alt) {
    cellSize = cellSize || 2;
    margin = typeof margin == "undefined" ? cellSize * 4 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    let img = "";
    img += "<img";
    img += ' src="';
    img += _this.createDataURL(cellSize, margin);
    img += '"';
    img += ' width="';
    img += size;
    img += '"';
    img += ' height="';
    img += size;
    img += '"';
    if (alt) {
      img += ' alt="';
      img += escapeXml(alt);
      img += '"';
    }
    img += "/>";
    return img;
  };
  const escapeXml = function(s) {
    let escaped = "";
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charAt(i);
      switch (c) {
        case "<":
          escaped += "&lt;";
          break;
        case ">":
          escaped += "&gt;";
          break;
        case "&":
          escaped += "&amp;";
          break;
        case '"':
          escaped += "&quot;";
          break;
        default:
          escaped += c;
          break;
      }
    }
    return escaped;
  };
  const _createHalfASCII = function(margin) {
    const cellSize = 1;
    margin = typeof margin == "undefined" ? cellSize * 2 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    let y, x, r1, r2, p;
    const blocks = {
      "\u2588\u2588": "\u2588",
      "\u2588 ": "\u2580",
      " \u2588": "\u2584",
      "  ": " "
    };
    const blocksLastLineNoMargin = {
      "\u2588\u2588": "\u2580",
      "\u2588 ": "\u2580",
      " \u2588": " ",
      "  ": " "
    };
    let ascii = "";
    for (y = 0; y < size; y += 2) {
      r1 = Math.floor((y - min) / cellSize);
      r2 = Math.floor((y + 1 - min) / cellSize);
      for (x = 0; x < size; x += 1) {
        p = "\u2588";
        if (min <= x && x < max && min <= y && y < max && _this.isDark(r1, Math.floor((x - min) / cellSize))) {
          p = " ";
        }
        if (min <= x && x < max && min <= y + 1 && y + 1 < max && _this.isDark(r2, Math.floor((x - min) / cellSize))) {
          p += " ";
        } else {
          p += "\u2588";
        }
        ascii += margin < 1 && y + 1 >= max ? blocksLastLineNoMargin[p] : blocks[p];
      }
      ascii += "\n";
    }
    if (size % 2 && margin > 0) {
      return ascii.substring(0, ascii.length - size - 1) + Array(size + 1).join("\u2580");
    }
    return ascii.substring(0, ascii.length - 1);
  };
  _this.createASCII = function(cellSize, margin) {
    cellSize = cellSize || 1;
    if (cellSize < 2) {
      return _createHalfASCII(margin);
    }
    cellSize -= 1;
    margin = typeof margin == "undefined" ? cellSize * 2 : margin;
    const size = _this.getModuleCount() * cellSize + margin * 2;
    const min = margin;
    const max = size - margin;
    let y, x, r, p;
    const white = Array(cellSize + 1).join("\u2588\u2588");
    const black = Array(cellSize + 1).join("  ");
    let ascii = "";
    let line = "";
    for (y = 0; y < size; y += 1) {
      r = Math.floor((y - min) / cellSize);
      line = "";
      for (x = 0; x < size; x += 1) {
        p = 1;
        if (min <= x && x < max && min <= y && y < max && _this.isDark(r, Math.floor((x - min) / cellSize))) {
          p = 0;
        }
        line += p ? white : black;
      }
      for (r = 0; r < cellSize; r += 1) {
        ascii += line + "\n";
      }
    }
    return ascii.substring(0, ascii.length - 1);
  };
  _this.renderTo2dContext = function(context, cellSize) {
    cellSize = cellSize || 2;
    const length = _this.getModuleCount();
    for (let row = 0; row < length; row++) {
      for (let col = 0; col < length; col++) {
        context.fillStyle = _this.isDark(row, col) ? "black" : "white";
        context.fillRect(col * cellSize, row * cellSize, cellSize, cellSize);
      }
    }
  };
  return _this;
};
qrcode.stringToBytes = function(s) {
  const bytes = [];
  for (let i = 0; i < s.length; i += 1) {
    const c = s.charCodeAt(i);
    bytes.push(c & 255);
  }
  return bytes;
};
qrcode.createStringToBytes = function(unicodeData, numChars) {
  const unicodeMap = (function() {
    const bin = base64DecodeInputStream(unicodeData);
    const read = function() {
      const b = bin.read();
      if (b == -1) throw "eof";
      return b;
    };
    let count = 0;
    const unicodeMap2 = {};
    while (true) {
      const b0 = bin.read();
      if (b0 == -1) break;
      const b1 = read();
      const b2 = read();
      const b3 = read();
      const k = String.fromCharCode(b0 << 8 | b1);
      const v = b2 << 8 | b3;
      unicodeMap2[k] = v;
      count += 1;
    }
    if (count != numChars) {
      throw count + " != " + numChars;
    }
    return unicodeMap2;
  })();
  const unknownChar = "?".charCodeAt(0);
  return function(s) {
    const bytes = [];
    for (let i = 0; i < s.length; i += 1) {
      const c = s.charCodeAt(i);
      if (c < 128) {
        bytes.push(c);
      } else {
        const b = unicodeMap[s.charAt(i)];
        if (typeof b == "number") {
          if ((b & 255) == b) {
            bytes.push(b);
          } else {
            bytes.push(b >>> 8);
            bytes.push(b & 255);
          }
        } else {
          bytes.push(unknownChar);
        }
      }
    }
    return bytes;
  };
};
var QRMode = {
  MODE_NUMBER: 1 << 0,
  MODE_ALPHA_NUM: 1 << 1,
  MODE_8BIT_BYTE: 1 << 2,
  MODE_KANJI: 1 << 3
};
var QRErrorCorrectionLevel = {
  L: 1,
  M: 0,
  Q: 3,
  H: 2
};
var QRMaskPattern = {
  PATTERN000: 0,
  PATTERN001: 1,
  PATTERN010: 2,
  PATTERN011: 3,
  PATTERN100: 4,
  PATTERN101: 5,
  PATTERN110: 6,
  PATTERN111: 7
};
var QRUtil = (function() {
  const PATTERN_POSITION_TABLE = [
    [],
    [6, 18],
    [6, 22],
    [6, 26],
    [6, 30],
    [6, 34],
    [6, 22, 38],
    [6, 24, 42],
    [6, 26, 46],
    [6, 28, 50],
    [6, 30, 54],
    [6, 32, 58],
    [6, 34, 62],
    [6, 26, 46, 66],
    [6, 26, 48, 70],
    [6, 26, 50, 74],
    [6, 30, 54, 78],
    [6, 30, 56, 82],
    [6, 30, 58, 86],
    [6, 34, 62, 90],
    [6, 28, 50, 72, 94],
    [6, 26, 50, 74, 98],
    [6, 30, 54, 78, 102],
    [6, 28, 54, 80, 106],
    [6, 32, 58, 84, 110],
    [6, 30, 58, 86, 114],
    [6, 34, 62, 90, 118],
    [6, 26, 50, 74, 98, 122],
    [6, 30, 54, 78, 102, 126],
    [6, 26, 52, 78, 104, 130],
    [6, 30, 56, 82, 108, 134],
    [6, 34, 60, 86, 112, 138],
    [6, 30, 58, 86, 114, 142],
    [6, 34, 62, 90, 118, 146],
    [6, 30, 54, 78, 102, 126, 150],
    [6, 24, 50, 76, 102, 128, 154],
    [6, 28, 54, 80, 106, 132, 158],
    [6, 32, 58, 84, 110, 136, 162],
    [6, 26, 54, 82, 110, 138, 166],
    [6, 30, 58, 86, 114, 142, 170]
  ];
  const G15 = 1 << 10 | 1 << 8 | 1 << 5 | 1 << 4 | 1 << 2 | 1 << 1 | 1 << 0;
  const G18 = 1 << 12 | 1 << 11 | 1 << 10 | 1 << 9 | 1 << 8 | 1 << 5 | 1 << 2 | 1 << 0;
  const G15_MASK = 1 << 14 | 1 << 12 | 1 << 10 | 1 << 4 | 1 << 1;
  const _this = {};
  const getBCHDigit = function(data) {
    let digit = 0;
    while (data != 0) {
      digit += 1;
      data >>>= 1;
    }
    return digit;
  };
  _this.getBCHTypeInfo = function(data) {
    let d = data << 10;
    while (getBCHDigit(d) - getBCHDigit(G15) >= 0) {
      d ^= G15 << getBCHDigit(d) - getBCHDigit(G15);
    }
    return (data << 10 | d) ^ G15_MASK;
  };
  _this.getBCHTypeNumber = function(data) {
    let d = data << 12;
    while (getBCHDigit(d) - getBCHDigit(G18) >= 0) {
      d ^= G18 << getBCHDigit(d) - getBCHDigit(G18);
    }
    return data << 12 | d;
  };
  _this.getPatternPosition = function(typeNumber) {
    return PATTERN_POSITION_TABLE[typeNumber - 1];
  };
  _this.getMaskFunction = function(maskPattern) {
    switch (maskPattern) {
      case QRMaskPattern.PATTERN000:
        return function(i, j) {
          return (i + j) % 2 == 0;
        };
      case QRMaskPattern.PATTERN001:
        return function(i, j) {
          return i % 2 == 0;
        };
      case QRMaskPattern.PATTERN010:
        return function(i, j) {
          return j % 3 == 0;
        };
      case QRMaskPattern.PATTERN011:
        return function(i, j) {
          return (i + j) % 3 == 0;
        };
      case QRMaskPattern.PATTERN100:
        return function(i, j) {
          return (Math.floor(i / 2) + Math.floor(j / 3)) % 2 == 0;
        };
      case QRMaskPattern.PATTERN101:
        return function(i, j) {
          return i * j % 2 + i * j % 3 == 0;
        };
      case QRMaskPattern.PATTERN110:
        return function(i, j) {
          return (i * j % 2 + i * j % 3) % 2 == 0;
        };
      case QRMaskPattern.PATTERN111:
        return function(i, j) {
          return (i * j % 3 + (i + j) % 2) % 2 == 0;
        };
      default:
        throw "bad maskPattern:" + maskPattern;
    }
  };
  _this.getErrorCorrectPolynomial = function(errorCorrectLength) {
    let a = qrPolynomial([1], 0);
    for (let i = 0; i < errorCorrectLength; i += 1) {
      a = a.multiply(qrPolynomial([1, QRMath.gexp(i)], 0));
    }
    return a;
  };
  _this.getLengthInBits = function(mode, type) {
    if (1 <= type && type < 10) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 10;
        case QRMode.MODE_ALPHA_NUM:
          return 9;
        case QRMode.MODE_8BIT_BYTE:
          return 8;
        case QRMode.MODE_KANJI:
          return 8;
        default:
          throw "mode:" + mode;
      }
    } else if (type < 27) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 12;
        case QRMode.MODE_ALPHA_NUM:
          return 11;
        case QRMode.MODE_8BIT_BYTE:
          return 16;
        case QRMode.MODE_KANJI:
          return 10;
        default:
          throw "mode:" + mode;
      }
    } else if (type < 41) {
      switch (mode) {
        case QRMode.MODE_NUMBER:
          return 14;
        case QRMode.MODE_ALPHA_NUM:
          return 13;
        case QRMode.MODE_8BIT_BYTE:
          return 16;
        case QRMode.MODE_KANJI:
          return 12;
        default:
          throw "mode:" + mode;
      }
    } else {
      throw "type:" + type;
    }
  };
  _this.getLostPoint = function(qrcode3) {
    const moduleCount = qrcode3.getModuleCount();
    let lostPoint = 0;
    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount; col += 1) {
        let sameCount = 0;
        const dark = qrcode3.isDark(row, col);
        for (let r = -1; r <= 1; r += 1) {
          if (row + r < 0 || moduleCount <= row + r) {
            continue;
          }
          for (let c = -1; c <= 1; c += 1) {
            if (col + c < 0 || moduleCount <= col + c) {
              continue;
            }
            if (r == 0 && c == 0) {
              continue;
            }
            if (dark == qrcode3.isDark(row + r, col + c)) {
              sameCount += 1;
            }
          }
        }
        if (sameCount > 5) {
          lostPoint += 3 + sameCount - 5;
        }
      }
    }
    ;
    for (let row = 0; row < moduleCount - 1; row += 1) {
      for (let col = 0; col < moduleCount - 1; col += 1) {
        let count = 0;
        if (qrcode3.isDark(row, col)) count += 1;
        if (qrcode3.isDark(row + 1, col)) count += 1;
        if (qrcode3.isDark(row, col + 1)) count += 1;
        if (qrcode3.isDark(row + 1, col + 1)) count += 1;
        if (count == 0 || count == 4) {
          lostPoint += 3;
        }
      }
    }
    for (let row = 0; row < moduleCount; row += 1) {
      for (let col = 0; col < moduleCount - 6; col += 1) {
        if (qrcode3.isDark(row, col) && !qrcode3.isDark(row, col + 1) && qrcode3.isDark(row, col + 2) && qrcode3.isDark(row, col + 3) && qrcode3.isDark(row, col + 4) && !qrcode3.isDark(row, col + 5) && qrcode3.isDark(row, col + 6)) {
          lostPoint += 40;
        }
      }
    }
    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount - 6; row += 1) {
        if (qrcode3.isDark(row, col) && !qrcode3.isDark(row + 1, col) && qrcode3.isDark(row + 2, col) && qrcode3.isDark(row + 3, col) && qrcode3.isDark(row + 4, col) && !qrcode3.isDark(row + 5, col) && qrcode3.isDark(row + 6, col)) {
          lostPoint += 40;
        }
      }
    }
    let darkCount = 0;
    for (let col = 0; col < moduleCount; col += 1) {
      for (let row = 0; row < moduleCount; row += 1) {
        if (qrcode3.isDark(row, col)) {
          darkCount += 1;
        }
      }
    }
    const ratio = Math.abs(100 * darkCount / moduleCount / moduleCount - 50) / 5;
    lostPoint += ratio * 10;
    return lostPoint;
  };
  return _this;
})();
var QRMath = (function() {
  const EXP_TABLE = new Array(256);
  const LOG_TABLE = new Array(256);
  for (let i = 0; i < 8; i += 1) {
    EXP_TABLE[i] = 1 << i;
  }
  for (let i = 8; i < 256; i += 1) {
    EXP_TABLE[i] = EXP_TABLE[i - 4] ^ EXP_TABLE[i - 5] ^ EXP_TABLE[i - 6] ^ EXP_TABLE[i - 8];
  }
  for (let i = 0; i < 255; i += 1) {
    LOG_TABLE[EXP_TABLE[i]] = i;
  }
  const _this = {};
  _this.glog = function(n) {
    if (n < 1) {
      throw "glog(" + n + ")";
    }
    return LOG_TABLE[n];
  };
  _this.gexp = function(n) {
    while (n < 0) {
      n += 255;
    }
    while (n >= 256) {
      n -= 255;
    }
    return EXP_TABLE[n];
  };
  return _this;
})();
var qrPolynomial = function(num, shift) {
  if (typeof num.length == "undefined") {
    throw num.length + "/" + shift;
  }
  const _num = (function() {
    let offset = 0;
    while (offset < num.length && num[offset] == 0) {
      offset += 1;
    }
    const _num2 = new Array(num.length - offset + shift);
    for (let i = 0; i < num.length - offset; i += 1) {
      _num2[i] = num[i + offset];
    }
    return _num2;
  })();
  const _this = {};
  _this.getAt = function(index) {
    return _num[index];
  };
  _this.getLength = function() {
    return _num.length;
  };
  _this.multiply = function(e) {
    const num2 = new Array(_this.getLength() + e.getLength() - 1);
    for (let i = 0; i < _this.getLength(); i += 1) {
      for (let j = 0; j < e.getLength(); j += 1) {
        num2[i + j] ^= QRMath.gexp(QRMath.glog(_this.getAt(i)) + QRMath.glog(e.getAt(j)));
      }
    }
    return qrPolynomial(num2, 0);
  };
  _this.mod = function(e) {
    if (_this.getLength() - e.getLength() < 0) {
      return _this;
    }
    const ratio = QRMath.glog(_this.getAt(0)) - QRMath.glog(e.getAt(0));
    const num2 = new Array(_this.getLength());
    for (let i = 0; i < _this.getLength(); i += 1) {
      num2[i] = _this.getAt(i);
    }
    for (let i = 0; i < e.getLength(); i += 1) {
      num2[i] ^= QRMath.gexp(QRMath.glog(e.getAt(i)) + ratio);
    }
    return qrPolynomial(num2, 0).mod(e);
  };
  return _this;
};
var QRRSBlock = (function() {
  const RS_BLOCK_TABLE = [
    // L
    // M
    // Q
    // H
    // 1
    [1, 26, 19],
    [1, 26, 16],
    [1, 26, 13],
    [1, 26, 9],
    // 2
    [1, 44, 34],
    [1, 44, 28],
    [1, 44, 22],
    [1, 44, 16],
    // 3
    [1, 70, 55],
    [1, 70, 44],
    [2, 35, 17],
    [2, 35, 13],
    // 4
    [1, 100, 80],
    [2, 50, 32],
    [2, 50, 24],
    [4, 25, 9],
    // 5
    [1, 134, 108],
    [2, 67, 43],
    [2, 33, 15, 2, 34, 16],
    [2, 33, 11, 2, 34, 12],
    // 6
    [2, 86, 68],
    [4, 43, 27],
    [4, 43, 19],
    [4, 43, 15],
    // 7
    [2, 98, 78],
    [4, 49, 31],
    [2, 32, 14, 4, 33, 15],
    [4, 39, 13, 1, 40, 14],
    // 8
    [2, 121, 97],
    [2, 60, 38, 2, 61, 39],
    [4, 40, 18, 2, 41, 19],
    [4, 40, 14, 2, 41, 15],
    // 9
    [2, 146, 116],
    [3, 58, 36, 2, 59, 37],
    [4, 36, 16, 4, 37, 17],
    [4, 36, 12, 4, 37, 13],
    // 10
    [2, 86, 68, 2, 87, 69],
    [4, 69, 43, 1, 70, 44],
    [6, 43, 19, 2, 44, 20],
    [6, 43, 15, 2, 44, 16],
    // 11
    [4, 101, 81],
    [1, 80, 50, 4, 81, 51],
    [4, 50, 22, 4, 51, 23],
    [3, 36, 12, 8, 37, 13],
    // 12
    [2, 116, 92, 2, 117, 93],
    [6, 58, 36, 2, 59, 37],
    [4, 46, 20, 6, 47, 21],
    [7, 42, 14, 4, 43, 15],
    // 13
    [4, 133, 107],
    [8, 59, 37, 1, 60, 38],
    [8, 44, 20, 4, 45, 21],
    [12, 33, 11, 4, 34, 12],
    // 14
    [3, 145, 115, 1, 146, 116],
    [4, 64, 40, 5, 65, 41],
    [11, 36, 16, 5, 37, 17],
    [11, 36, 12, 5, 37, 13],
    // 15
    [5, 109, 87, 1, 110, 88],
    [5, 65, 41, 5, 66, 42],
    [5, 54, 24, 7, 55, 25],
    [11, 36, 12, 7, 37, 13],
    // 16
    [5, 122, 98, 1, 123, 99],
    [7, 73, 45, 3, 74, 46],
    [15, 43, 19, 2, 44, 20],
    [3, 45, 15, 13, 46, 16],
    // 17
    [1, 135, 107, 5, 136, 108],
    [10, 74, 46, 1, 75, 47],
    [1, 50, 22, 15, 51, 23],
    [2, 42, 14, 17, 43, 15],
    // 18
    [5, 150, 120, 1, 151, 121],
    [9, 69, 43, 4, 70, 44],
    [17, 50, 22, 1, 51, 23],
    [2, 42, 14, 19, 43, 15],
    // 19
    [3, 141, 113, 4, 142, 114],
    [3, 70, 44, 11, 71, 45],
    [17, 47, 21, 4, 48, 22],
    [9, 39, 13, 16, 40, 14],
    // 20
    [3, 135, 107, 5, 136, 108],
    [3, 67, 41, 13, 68, 42],
    [15, 54, 24, 5, 55, 25],
    [15, 43, 15, 10, 44, 16],
    // 21
    [4, 144, 116, 4, 145, 117],
    [17, 68, 42],
    [17, 50, 22, 6, 51, 23],
    [19, 46, 16, 6, 47, 17],
    // 22
    [2, 139, 111, 7, 140, 112],
    [17, 74, 46],
    [7, 54, 24, 16, 55, 25],
    [34, 37, 13],
    // 23
    [4, 151, 121, 5, 152, 122],
    [4, 75, 47, 14, 76, 48],
    [11, 54, 24, 14, 55, 25],
    [16, 45, 15, 14, 46, 16],
    // 24
    [6, 147, 117, 4, 148, 118],
    [6, 73, 45, 14, 74, 46],
    [11, 54, 24, 16, 55, 25],
    [30, 46, 16, 2, 47, 17],
    // 25
    [8, 132, 106, 4, 133, 107],
    [8, 75, 47, 13, 76, 48],
    [7, 54, 24, 22, 55, 25],
    [22, 45, 15, 13, 46, 16],
    // 26
    [10, 142, 114, 2, 143, 115],
    [19, 74, 46, 4, 75, 47],
    [28, 50, 22, 6, 51, 23],
    [33, 46, 16, 4, 47, 17],
    // 27
    [8, 152, 122, 4, 153, 123],
    [22, 73, 45, 3, 74, 46],
    [8, 53, 23, 26, 54, 24],
    [12, 45, 15, 28, 46, 16],
    // 28
    [3, 147, 117, 10, 148, 118],
    [3, 73, 45, 23, 74, 46],
    [4, 54, 24, 31, 55, 25],
    [11, 45, 15, 31, 46, 16],
    // 29
    [7, 146, 116, 7, 147, 117],
    [21, 73, 45, 7, 74, 46],
    [1, 53, 23, 37, 54, 24],
    [19, 45, 15, 26, 46, 16],
    // 30
    [5, 145, 115, 10, 146, 116],
    [19, 75, 47, 10, 76, 48],
    [15, 54, 24, 25, 55, 25],
    [23, 45, 15, 25, 46, 16],
    // 31
    [13, 145, 115, 3, 146, 116],
    [2, 74, 46, 29, 75, 47],
    [42, 54, 24, 1, 55, 25],
    [23, 45, 15, 28, 46, 16],
    // 32
    [17, 145, 115],
    [10, 74, 46, 23, 75, 47],
    [10, 54, 24, 35, 55, 25],
    [19, 45, 15, 35, 46, 16],
    // 33
    [17, 145, 115, 1, 146, 116],
    [14, 74, 46, 21, 75, 47],
    [29, 54, 24, 19, 55, 25],
    [11, 45, 15, 46, 46, 16],
    // 34
    [13, 145, 115, 6, 146, 116],
    [14, 74, 46, 23, 75, 47],
    [44, 54, 24, 7, 55, 25],
    [59, 46, 16, 1, 47, 17],
    // 35
    [12, 151, 121, 7, 152, 122],
    [12, 75, 47, 26, 76, 48],
    [39, 54, 24, 14, 55, 25],
    [22, 45, 15, 41, 46, 16],
    // 36
    [6, 151, 121, 14, 152, 122],
    [6, 75, 47, 34, 76, 48],
    [46, 54, 24, 10, 55, 25],
    [2, 45, 15, 64, 46, 16],
    // 37
    [17, 152, 122, 4, 153, 123],
    [29, 74, 46, 14, 75, 47],
    [49, 54, 24, 10, 55, 25],
    [24, 45, 15, 46, 46, 16],
    // 38
    [4, 152, 122, 18, 153, 123],
    [13, 74, 46, 32, 75, 47],
    [48, 54, 24, 14, 55, 25],
    [42, 45, 15, 32, 46, 16],
    // 39
    [20, 147, 117, 4, 148, 118],
    [40, 75, 47, 7, 76, 48],
    [43, 54, 24, 22, 55, 25],
    [10, 45, 15, 67, 46, 16],
    // 40
    [19, 148, 118, 6, 149, 119],
    [18, 75, 47, 31, 76, 48],
    [34, 54, 24, 34, 55, 25],
    [20, 45, 15, 61, 46, 16]
  ];
  const qrRSBlock = function(totalCount, dataCount) {
    const _this2 = {};
    _this2.totalCount = totalCount;
    _this2.dataCount = dataCount;
    return _this2;
  };
  const _this = {};
  const getRsBlockTable = function(typeNumber, errorCorrectionLevel) {
    switch (errorCorrectionLevel) {
      case QRErrorCorrectionLevel.L:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 0];
      case QRErrorCorrectionLevel.M:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 1];
      case QRErrorCorrectionLevel.Q:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 2];
      case QRErrorCorrectionLevel.H:
        return RS_BLOCK_TABLE[(typeNumber - 1) * 4 + 3];
      default:
        return void 0;
    }
  };
  _this.getRSBlocks = function(typeNumber, errorCorrectionLevel) {
    const rsBlock = getRsBlockTable(typeNumber, errorCorrectionLevel);
    if (typeof rsBlock == "undefined") {
      throw "bad rs block @ typeNumber:" + typeNumber + "/errorCorrectionLevel:" + errorCorrectionLevel;
    }
    const length = rsBlock.length / 3;
    const list = [];
    for (let i = 0; i < length; i += 1) {
      const count = rsBlock[i * 3 + 0];
      const totalCount = rsBlock[i * 3 + 1];
      const dataCount = rsBlock[i * 3 + 2];
      for (let j = 0; j < count; j += 1) {
        list.push(qrRSBlock(totalCount, dataCount));
      }
    }
    return list;
  };
  return _this;
})();
var qrBitBuffer = function() {
  const _buffer = [];
  let _length = 0;
  const _this = {};
  _this.getBuffer = function() {
    return _buffer;
  };
  _this.getAt = function(index) {
    const bufIndex = Math.floor(index / 8);
    return (_buffer[bufIndex] >>> 7 - index % 8 & 1) == 1;
  };
  _this.put = function(num, length) {
    for (let i = 0; i < length; i += 1) {
      _this.putBit((num >>> length - i - 1 & 1) == 1);
    }
  };
  _this.getLengthInBits = function() {
    return _length;
  };
  _this.putBit = function(bit) {
    const bufIndex = Math.floor(_length / 8);
    if (_buffer.length <= bufIndex) {
      _buffer.push(0);
    }
    if (bit) {
      _buffer[bufIndex] |= 128 >>> _length % 8;
    }
    _length += 1;
  };
  return _this;
};
var qrNumber = function(data) {
  const _mode = QRMode.MODE_NUMBER;
  const _data = data;
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _data.length;
  };
  _this.write = function(buffer) {
    const data2 = _data;
    let i = 0;
    while (i + 2 < data2.length) {
      buffer.put(strToNum(data2.substring(i, i + 3)), 10);
      i += 3;
    }
    if (i < data2.length) {
      if (data2.length - i == 1) {
        buffer.put(strToNum(data2.substring(i, i + 1)), 4);
      } else if (data2.length - i == 2) {
        buffer.put(strToNum(data2.substring(i, i + 2)), 7);
      }
    }
  };
  const strToNum = function(s) {
    let num = 0;
    for (let i = 0; i < s.length; i += 1) {
      num = num * 10 + chatToNum(s.charAt(i));
    }
    return num;
  };
  const chatToNum = function(c) {
    if ("0" <= c && c <= "9") {
      return c.charCodeAt(0) - "0".charCodeAt(0);
    }
    throw "illegal char :" + c;
  };
  return _this;
};
var qrAlphaNum = function(data) {
  const _mode = QRMode.MODE_ALPHA_NUM;
  const _data = data;
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _data.length;
  };
  _this.write = function(buffer) {
    const s = _data;
    let i = 0;
    while (i + 1 < s.length) {
      buffer.put(
        getCode(s.charAt(i)) * 45 + getCode(s.charAt(i + 1)),
        11
      );
      i += 2;
    }
    if (i < s.length) {
      buffer.put(getCode(s.charAt(i)), 6);
    }
  };
  const getCode = function(c) {
    if ("0" <= c && c <= "9") {
      return c.charCodeAt(0) - "0".charCodeAt(0);
    } else if ("A" <= c && c <= "Z") {
      return c.charCodeAt(0) - "A".charCodeAt(0) + 10;
    } else {
      switch (c) {
        case " ":
          return 36;
        case "$":
          return 37;
        case "%":
          return 38;
        case "*":
          return 39;
        case "+":
          return 40;
        case "-":
          return 41;
        case ".":
          return 42;
        case "/":
          return 43;
        case ":":
          return 44;
        default:
          throw "illegal char :" + c;
      }
    }
  };
  return _this;
};
var qr8BitByte = function(data) {
  const _mode = QRMode.MODE_8BIT_BYTE;
  const _data = data;
  const _bytes = qrcode.stringToBytes(data);
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return _bytes.length;
  };
  _this.write = function(buffer) {
    for (let i = 0; i < _bytes.length; i += 1) {
      buffer.put(_bytes[i], 8);
    }
  };
  return _this;
};
var qrKanji = function(data) {
  const _mode = QRMode.MODE_KANJI;
  const _data = data;
  const stringToBytes2 = qrcode.stringToBytes;
  !(function(c, code) {
    const test = stringToBytes2(c);
    if (test.length != 2 || (test[0] << 8 | test[1]) != code) {
      throw "sjis not supported.";
    }
  })("\u53CB", 38726);
  const _bytes = stringToBytes2(data);
  const _this = {};
  _this.getMode = function() {
    return _mode;
  };
  _this.getLength = function(buffer) {
    return ~~(_bytes.length / 2);
  };
  _this.write = function(buffer) {
    const data2 = _bytes;
    let i = 0;
    while (i + 1 < data2.length) {
      let c = (255 & data2[i]) << 8 | 255 & data2[i + 1];
      if (33088 <= c && c <= 40956) {
        c -= 33088;
      } else if (57408 <= c && c <= 60351) {
        c -= 49472;
      } else {
        throw "illegal char at " + (i + 1) + "/" + c;
      }
      c = (c >>> 8 & 255) * 192 + (c & 255);
      buffer.put(c, 13);
      i += 2;
    }
    if (i < data2.length) {
      throw "illegal char at " + (i + 1);
    }
  };
  return _this;
};
var byteArrayOutputStream = function() {
  const _bytes = [];
  const _this = {};
  _this.writeByte = function(b) {
    _bytes.push(b & 255);
  };
  _this.writeShort = function(i) {
    _this.writeByte(i);
    _this.writeByte(i >>> 8);
  };
  _this.writeBytes = function(b, off, len) {
    off = off || 0;
    len = len || b.length;
    for (let i = 0; i < len; i += 1) {
      _this.writeByte(b[i + off]);
    }
  };
  _this.writeString = function(s) {
    for (let i = 0; i < s.length; i += 1) {
      _this.writeByte(s.charCodeAt(i));
    }
  };
  _this.toByteArray = function() {
    return _bytes;
  };
  _this.toString = function() {
    let s = "";
    s += "[";
    for (let i = 0; i < _bytes.length; i += 1) {
      if (i > 0) {
        s += ",";
      }
      s += _bytes[i];
    }
    s += "]";
    return s;
  };
  return _this;
};
var base64EncodeOutputStream = function() {
  let _buffer = 0;
  let _buflen = 0;
  let _length = 0;
  let _base64 = "";
  const _this = {};
  const writeEncoded = function(b) {
    _base64 += String.fromCharCode(encode(b & 63));
  };
  const encode = function(n) {
    if (n < 0) {
      throw "n:" + n;
    } else if (n < 26) {
      return 65 + n;
    } else if (n < 52) {
      return 97 + (n - 26);
    } else if (n < 62) {
      return 48 + (n - 52);
    } else if (n == 62) {
      return 43;
    } else if (n == 63) {
      return 47;
    } else {
      throw "n:" + n;
    }
  };
  _this.writeByte = function(n) {
    _buffer = _buffer << 8 | n & 255;
    _buflen += 8;
    _length += 1;
    while (_buflen >= 6) {
      writeEncoded(_buffer >>> _buflen - 6);
      _buflen -= 6;
    }
  };
  _this.flush = function() {
    if (_buflen > 0) {
      writeEncoded(_buffer << 6 - _buflen);
      _buffer = 0;
      _buflen = 0;
    }
    if (_length % 3 != 0) {
      const padlen = 3 - _length % 3;
      for (let i = 0; i < padlen; i += 1) {
        _base64 += "=";
      }
    }
  };
  _this.toString = function() {
    return _base64;
  };
  return _this;
};
var base64DecodeInputStream = function(str) {
  const _str = str;
  let _pos = 0;
  let _buffer = 0;
  let _buflen = 0;
  const _this = {};
  _this.read = function() {
    while (_buflen < 8) {
      if (_pos >= _str.length) {
        if (_buflen == 0) {
          return -1;
        }
        throw "unexpected end of file./" + _buflen;
      }
      const c = _str.charAt(_pos);
      _pos += 1;
      if (c == "=") {
        _buflen = 0;
        return -1;
      } else if (c.match(/^\s$/)) {
        continue;
      }
      _buffer = _buffer << 6 | decode(c.charCodeAt(0));
      _buflen += 6;
    }
    const n = _buffer >>> _buflen - 8 & 255;
    _buflen -= 8;
    return n;
  };
  const decode = function(c) {
    if (65 <= c && c <= 90) {
      return c - 65;
    } else if (97 <= c && c <= 122) {
      return c - 97 + 26;
    } else if (48 <= c && c <= 57) {
      return c - 48 + 52;
    } else if (c == 43) {
      return 62;
    } else if (c == 47) {
      return 63;
    } else {
      throw "c:" + c;
    }
  };
  return _this;
};
var gifImage = function(width, height) {
  const _width = width;
  const _height = height;
  const _data = new Array(width * height);
  const _this = {};
  _this.setPixel = function(x, y, pixel) {
    _data[y * _width + x] = pixel;
  };
  _this.write = function(out) {
    out.writeString("GIF87a");
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(128);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(0);
    out.writeByte(255);
    out.writeByte(255);
    out.writeByte(255);
    out.writeString(",");
    out.writeShort(0);
    out.writeShort(0);
    out.writeShort(_width);
    out.writeShort(_height);
    out.writeByte(0);
    const lzwMinCodeSize = 2;
    const raster = getLZWRaster(lzwMinCodeSize);
    out.writeByte(lzwMinCodeSize);
    let offset = 0;
    while (raster.length - offset > 255) {
      out.writeByte(255);
      out.writeBytes(raster, offset, 255);
      offset += 255;
    }
    out.writeByte(raster.length - offset);
    out.writeBytes(raster, offset, raster.length - offset);
    out.writeByte(0);
    out.writeString(";");
  };
  const bitOutputStream = function(out) {
    const _out = out;
    let _bitLength = 0;
    let _bitBuffer = 0;
    const _this2 = {};
    _this2.write = function(data, length) {
      if (data >>> length != 0) {
        throw "length over";
      }
      while (_bitLength + length >= 8) {
        _out.writeByte(255 & (data << _bitLength | _bitBuffer));
        length -= 8 - _bitLength;
        data >>>= 8 - _bitLength;
        _bitBuffer = 0;
        _bitLength = 0;
      }
      _bitBuffer = data << _bitLength | _bitBuffer;
      _bitLength = _bitLength + length;
    };
    _this2.flush = function() {
      if (_bitLength > 0) {
        _out.writeByte(_bitBuffer);
      }
    };
    return _this2;
  };
  const getLZWRaster = function(lzwMinCodeSize) {
    const clearCode = 1 << lzwMinCodeSize;
    const endCode = (1 << lzwMinCodeSize) + 1;
    let bitLength = lzwMinCodeSize + 1;
    const table = lzwTable();
    for (let i = 0; i < clearCode; i += 1) {
      table.add(String.fromCharCode(i));
    }
    table.add(String.fromCharCode(clearCode));
    table.add(String.fromCharCode(endCode));
    const byteOut = byteArrayOutputStream();
    const bitOut = bitOutputStream(byteOut);
    bitOut.write(clearCode, bitLength);
    let dataIndex = 0;
    let s = String.fromCharCode(_data[dataIndex]);
    dataIndex += 1;
    while (dataIndex < _data.length) {
      const c = String.fromCharCode(_data[dataIndex]);
      dataIndex += 1;
      if (table.contains(s + c)) {
        s = s + c;
      } else {
        bitOut.write(table.indexOf(s), bitLength);
        if (table.size() < 4095) {
          if (table.size() == 1 << bitLength) {
            bitLength += 1;
          }
          table.add(s + c);
        }
        s = c;
      }
    }
    bitOut.write(table.indexOf(s), bitLength);
    bitOut.write(endCode, bitLength);
    bitOut.flush();
    return byteOut.toByteArray();
  };
  const lzwTable = function() {
    const _map = {};
    let _size = 0;
    const _this2 = {};
    _this2.add = function(key) {
      if (_this2.contains(key)) {
        throw "dup key:" + key;
      }
      _map[key] = _size;
      _size += 1;
    };
    _this2.size = function() {
      return _size;
    };
    _this2.indexOf = function(key) {
      return _map[key];
    };
    _this2.contains = function(key) {
      return typeof _map[key] != "undefined";
    };
    return _this2;
  };
  return _this;
};
var createDataURL = function(width, height, getPixel) {
  const gif = gifImage(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      gif.setPixel(x, y, getPixel(x, y));
    }
  }
  const b = byteArrayOutputStream();
  gif.write(b);
  const base64 = base64EncodeOutputStream();
  const bytes = b.toByteArray();
  for (let i = 0; i < bytes.length; i += 1) {
    base64.writeByte(bytes[i]);
  }
  base64.flush();
  return "data:image/gif;base64," + base64;
};
var qrcode_default = qrcode;
var stringToBytes = qrcode.stringToBytes;

// src/qr.ts
var PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
var CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();
function crc32(data) {
  let crc = 4294967295;
  for (const byte of data) crc = CRC_TABLE[(crc ^ byte) & 255] ^ crc >>> 8;
  return (crc ^ 4294967295) >>> 0;
}
function chunk(type, data) {
  const typeBytes = Buffer.from(type, "ascii");
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
  return Buffer.concat([length, typeBytes, data, crc]);
}
function renderQrPng(payload, options = {}) {
  if (typeof payload !== "string" || payload.length === 0 || payload.length > 2048) {
    throw new Error("QR payload must be a non-empty string of at most 2048 characters");
  }
  const qr = qrcode_default(0, "M");
  qr.addData(payload, "Byte");
  qr.make();
  const count = qr.getModuleCount();
  const scale = Math.max(2, Math.min(16, Math.floor(options.scale ?? 6)));
  const margin = Math.max(2, Math.min(12, Math.floor(options.margin ?? 4)));
  const side = (count + margin * 2) * scale;
  if (side > 1400) throw new Error("QR code is too large to render");
  const raw = Buffer.alloc((side + 1) * side, 255);
  for (let y = 0; y < side; y += 1) {
    raw[y * (side + 1)] = 0;
  }
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (!qr.isDark(row, col)) continue;
      const x0 = (margin + col) * scale;
      const y0 = (margin + row) * scale;
      for (let dy = 0; dy < scale; dy += 1) {
        const lineStart = (y0 + dy) * (side + 1) + 1 + x0;
        raw.fill(0, lineStart, lineStart + scale);
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(side, 0);
  ihdr.writeUInt32BE(side, 4);
  ihdr[8] = 8;
  ihdr[9] = 0;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    PNG_SIGNATURE,
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0))
  ]);
}

// src/mcp.ts
var AGENTBELL_MCP_TOOLS = [
  {
    name: "agentbell_pair",
    description: "\u4E3A AgentBell \u624B\u673A\u7ED1\u5B9A\u751F\u6210\u914D\u5BF9\u4E8C\u7EF4\u7801\u3002\u7528\u6237\u8BF4\u300C\u7ED1\u5B9A\u624B\u673A\u300D\u300C\u8FDE\u63A5\u624B\u673A\u300D\u300C\u626B\u7801\u300D\u300C\u914D\u5BF9\u4E8C\u7EF4\u7801\u300D\u6216\u6253\u5F00 /agentbell-pair \u65F6\u8C03\u7528\u3002Qoder \u5BF9\u8BDD\u4E0D\u76F4\u63A5\u6E32\u67D3 MCP \u5DE5\u5177\u7ED3\u679C\u5185\u7684\u56FE\u7247\uFF0C\u56E0\u6B64\u5DE5\u5177\u4F1A\u8FD4\u56DE\u4E00\u884C\u672C\u5730 PNG \u7684 Markdown \u56FE\u7247\u8BED\u6CD5\uFF1B\u4F60\u5FC5\u987B\u5728\u6700\u7EC8\u56DE\u590D\u4E2D\u539F\u6837\u5355\u72EC\u8F93\u51FA\u8FD9\u4E00\u884C\uFF08\u4E0D\u8981\u653E\u8FDB\u4EE3\u7801\u5757\u3001\u4E0D\u8981\u6539\u5199\u8DEF\u5F84\uFF09\uFF0C\u4E8C\u7EF4\u7801\u624D\u4F1A\u663E\u793A\u7ED9\u7528\u6237\u3002\u9ED8\u8BA4\u590D\u7528\u4ECD\u6709\u6548\u7684\u9080\u8BF7\uFF1B\u7528\u6237\u660E\u786E\u8981\u6C42\u91CD\u65B0\u751F\u6210\u65F6\u4F20 refresh=true\u3002",
    inputSchema: {
      type: "object",
      properties: {
        refresh: {
          type: "boolean",
          description: "\u4E3A true \u65F6\u7ACB\u5373\u751F\u6210\u65B0\u7684\u914D\u5BF9\u4E8C\u7EF4\u7801\u5E76\u4F5C\u5E9F\u65E7\u7A97\u53E3\u3002"
        },
        ttl_seconds: {
          type: "integer",
          minimum: 10,
          maximum: 3600,
          description: "\u53EF\u9009\uFF0C\u4E8C\u7EF4\u7801\u6709\u6548\u671F\u79D2\u6570\uFF08\u9ED8\u8BA4 300\uFF09\u3002"
        }
      },
      additionalProperties: false
    }
  },
  {
    name: "agentbell_status",
    description: "\u67E5\u770B AgentBell \u7535\u8111\u7AEF linkd \u662F\u5426\u8FD0\u884C\u3001\u624B\u673A\u914D\u5BF9\u548C\u5728\u7EBF\u72B6\u6001\uFF0C\u4EE5\u53CA\u6B63\u5728\u5171\u4EAB\u7684\u4F1A\u8BDD\u4E3B\u673A\u4FE1\u606F\u3002\u7528\u6237\u8BE2\u95EE\u624B\u673A\u662F\u5426\u8FDE\u4E0A\u3001AgentBell \u72B6\u6001\u65F6\u8C03\u7528\u3002",
    inputSchema: {
      type: "object",
      properties: {},
      additionalProperties: false
    }
  }
];
function toolError(message) {
  return { content: [{ type: "text", text: message }], isError: true };
}
function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}
function writeQoderPairingQr(dataDir, pairingId, png) {
  const dir = join4(dataDir, "qoder");
  mkdirSync6(dir, { recursive: true, mode: 448 });
  const safeId = pairingId.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 96) || "pairing";
  const file = join4(dir, `pair-${safeId}.png`);
  writeFileSync4(file, png, { mode: 384 });
  return file;
}
function qoderMarkdownImage(file) {
  const normalized = file.replace(/\\/g, "/").replace(/[<>]/g, "");
  return `![AgentBell \u624B\u673A\u914D\u5BF9\u4E8C\u7EF4\u7801](<${normalized}>)`;
}
function createAgentBellToolHandler(deps = {}) {
  let cached = null;
  return async (name, args) => {
    const dataDir = deps.dataDir ?? resolveDataDir();
    if (name === "agentbell_status") {
      try {
        const getStatus = deps.getStatus ?? currentHostStatus;
        const status = await getStatus(dataDir);
        if (!status) {
          return {
            content: [
              {
                type: "text",
                text: [
                  "AgentBell \u7535\u8111\u7AEF linkd \u76EE\u524D\u672A\u8FD0\u884C\u3002",
                  "\u5728 Qoder \u91CC\u5B8C\u6210\u4E00\u6B21\u5BF9\u8BDD\uFF0C\u6216\u8C03\u7528 agentbell_pair \u663E\u793A\u4E8C\u7EF4\u7801\u65F6\u4F1A\u81EA\u52A8\u542F\u52A8\uFF1B\u5B83\u4E0E DSH \u5171\u7528\u540C\u4E00\u4EFD\u6570\u636E\u4E0E\u624B\u673A\u7ED1\u5B9A\u3002"
                ].join("\n")
              }
            ]
          };
        }
        return { content: [{ type: "text", text: statusSummary(status) }] };
      } catch (error) {
        return toolError(`\u8BFB\u53D6 AgentBell \u72B6\u6001\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}`);
      }
    }
    if (name !== "agentbell_pair") return toolError(`\u672A\u77E5\u5DE5\u5177\uFF1A${name}`);
    const refresh = args.refresh === true;
    const rawTtl = args.ttl_seconds;
    let ttlSeconds;
    if (rawTtl !== void 0) {
      if (typeof rawTtl !== "number" || !Number.isFinite(rawTtl) || rawTtl < 10 || rawTtl > 3600) {
        return toolError("ttl_seconds \u9700\u8981\u662F 10\u20133600 \u4E4B\u95F4\u7684\u79D2\u6570");
      }
      ttlSeconds = Math.floor(rawTtl);
    }
    try {
      const nowMs = (deps.now ?? Date.now)();
      const reusable = Boolean(
        !refresh && ttlSeconds === void 0 && cached && cached.dataDir === dataDir && Date.parse(cached.window.expires_at) - nowMs > 15e3
      );
      let window;
      if (reusable && cached) {
        window = cached.window;
      } else {
        const createPairing = deps.createPairing ?? createPairingWindow;
        window = await createPairing({
          dataDir,
          ...deps.cliEntry || process.env.AGENTBELL_QODER_CLI_ENTRY ? { cliEntry: deps.cliEntry ?? qoderCliEntry() } : {},
          ...ttlSeconds !== void 0 ? { ttlSeconds } : {}
        });
        cached = { dataDir, window };
      }
      const png = (deps.renderQr ?? renderQrPng)(window.qr_payload);
      const imageFile = writeQoderPairingQr(dataDir, window.pairing_id, png);
      const markdownImage = qoderMarkdownImage(imageFile);
      let onlineLine = "";
      try {
        const status = await (deps.getStatus ?? currentHostStatus)(dataDir);
        if (status) {
          onlineLine = `
\u5DF2\u914D\u5BF9\u8BBE\u5907\uFF1A${status.devices.paired} \u53F0\uFF0C\u5728\u7EBF ${status.devices.online.length} \u53F0\u3002`;
        }
      } catch {
      }
      const text = [
        "\u4E8C\u7EF4\u7801\u5DF2\u751F\u6210\u3002\u8BF7\u5728\u6700\u7EC8\u56DE\u590D\u4E2D\u539F\u6837\u5355\u72EC\u8F93\u51FA\u4E0B\u9762\u8FD9\u4E00\u884C Markdown\uFF08\u4E0D\u8981\u653E\u8FDB\u4EE3\u7801\u5757\uFF0C\u4E0D\u8981\u6539\u5199\u8DEF\u5F84\uFF09\uFF0CQoder \u4F1A\u628A\u5B83\u6E32\u67D3\u6210\u53EF\u626B\u63CF\u7684\u4E8C\u7EF4\u7801\u56FE\u7247\uFF1A",
        "",
        markdownImage,
        "",
        `\u8BF7\u7528 AgentBell \u624B\u673A App \u626B\u63CF\u4E8C\u7EF4\u7801\uFF0C\u7ED1\u5B9A\u7535\u8111\u300C${window.host_name}\u300D\u3002`,
        `\u4E8C\u7EF4\u7801\u6709\u6548\u671F\u81F3 ${formatTime(window.expires_at)}\uFF1B\u7A97\u53E3\u4EC5\u53EF\u4F7F\u7528\u4E00\u6B21\uFF0C\u8BF7\u52FF\u628A\u4E8C\u7EF4\u7801\u8F6C\u53D1\u7ED9\u4ED6\u4EBA\u3002`,
        `\u7ED1\u5B9A\u540E\uFF0C\u8FD9\u53F0\u7535\u8111\u4E0A\u7684 DSH \u4E0E Qoder \u4F1A\u8BDD\u4F1A\u5171\u7528\u540C\u4E00\u4E2A\u624B\u673A\u7AEF\uFF1B\u65E0\u9700\u5728 Qoder \u91CC\u518D\u914D\u7F6E\u5730\u5740\u6216\u5BC6\u94A5\u3002${onlineLine}`
      ].join("\n");
      return {
        content: [{ type: "text", text }]
      };
    } catch (error) {
      return toolError(`\u751F\u6210 AgentBell \u914D\u5BF9\u4E8C\u7EF4\u7801\u5931\u8D25\uFF1A${error instanceof Error ? error.message : String(error)}`);
    }
  };
}
var MCP_PROTOCOL_FALLBACK = "2024-11-05";
function writeJsonLine(output, value) {
  output.write(`${JSON.stringify(value)}
`);
}
function isRecord2(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
async function runMcpServer(input = process.stdin, output = process.stdout, handler = createAgentBellToolHandler()) {
  let chain = Promise.resolve();
  const respond = (id, result) => {
    writeJsonLine(output, { jsonrpc: "2.0", id, result });
  };
  const respondError = (id, code, message) => {
    writeJsonLine(output, { jsonrpc: "2.0", id, error: { code, message } });
  };
  const handleMessage = async (message) => {
    const hasId = message.id !== void 0 && message.id !== null;
    const id = hasId ? message.id : null;
    if (typeof message.method !== "string") {
      if (hasId) respondError(id, -32600, "Invalid Request");
      return;
    }
    const params = isRecord2(message.params) ? message.params : {};
    switch (message.method) {
      case "initialize": {
        if (!hasId) return;
        const requested = typeof params.protocolVersion === "string" && params.protocolVersion.trim();
        respond(id, {
          protocolVersion: requested || MCP_PROTOCOL_FALLBACK,
          capabilities: { tools: { listChanged: false } },
          serverInfo: { name: "agentbell-qoder", version: "0.1.0" },
          instructions: "AgentBell \u5C06\u8FD9\u53F0\u7535\u8111\u4E0A\u7684 Qoder \u4E0E DSH \u4F1A\u8BDD\u72B6\u6001\u540C\u6B65\u5230\u624B\u673A\u3002\u7528\u6237\u8981\u6C42\u7ED1\u5B9A\u624B\u673A\u3001\u626B\u7801\u914D\u5BF9\u8BE5\u7535\u8111\u65F6\uFF0C\u8C03\u7528 agentbell_pair\uFF1B\u5DE5\u5177\u8FD4\u56DE\u7684\u6587\u672C\u4E2D\u6709\u4E00\u884C `![AgentBell \u624B\u673A\u914D\u5BF9\u4E8C\u7EF4\u7801](<...>)`\uFF0C\u5FC5\u987B\u5728\u6700\u7EC8\u56DE\u590D\u91CC\u539F\u6837\u5355\u72EC\u8F93\u51FA\u8FD9\u4E00\u884C\uFF08\u4E0D\u8981\u653E\u8FDB\u4EE3\u7801\u5757\uFF09\uFF0C\u5426\u5219 Qoder \u4E0D\u4F1A\u663E\u793A\u4E8C\u7EF4\u7801\u3002"
        });
        return;
      }
      case "notifications/initialized":
      case "notifications/cancelled":
        return;
      case "ping": {
        if (hasId) respond(id, {});
        return;
      }
      case "tools/list": {
        if (hasId) respond(id, { tools: AGENTBELL_MCP_TOOLS });
        return;
      }
      case "tools/call": {
        if (!hasId) return;
        const name = typeof params.name === "string" ? params.name : "";
        const args = isRecord2(params.arguments) ? params.arguments : {};
        if (!name) {
          respondError(id, -32602, "tools/call requires a tool name");
          return;
        }
        if (!AGENTBELL_MCP_TOOLS.some((tool) => tool.name === name)) {
          respondError(id, -32602, `Unknown tool: ${name}`);
          return;
        }
        try {
          respond(id, await handler(name, args));
        } catch (error) {
          respondError(id, -32603, error instanceof Error ? error.message : "Tool execution failed");
        }
        return;
      }
      default: {
        if (hasId) respondError(id, -32601, `Method not found: ${message.method}`);
      }
    }
  };
  input.setEncoding("utf8");
  let buffer = "";
  await new Promise((resolveDrain) => {
    input.on("data", (chunk2) => {
      buffer += chunk2.toString();
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        newline = buffer.indexOf("\n");
        if (!line) continue;
        chain = chain.then(async () => {
          let parsed;
          try {
            parsed = JSON.parse(line);
          } catch {
            return;
          }
          if (!isRecord2(parsed)) return;
          try {
            await handleMessage(parsed);
          } catch (error) {
            logQoder(resolveDataDir(), `mcp handler error: ${error instanceof Error ? error.message : String(error)}`);
          }
        });
      }
    });
    input.on("end", () => {
      const tail = buffer.trim();
      if (tail) {
        chain = chain.then(async () => {
          try {
            const parsed = JSON.parse(tail);
            if (isRecord2(parsed)) await handleMessage(parsed);
          } catch {
          }
        });
      }
      void chain.finally(resolveDrain);
    });
    input.on("error", () => resolveDrain());
  });
}

// src/cli.ts
var VERSION = "0.1.0";
var HELP = `AgentBell Qoder connector (agentbell-qoder)

Usage:
  agentbell-qoder hook <EventName>          \u5904\u7406 Qoder hook\uFF08\u4ECE stdin \u8BFB\u53D6 JSON\uFF1B\u4E0D\u5199 stdout\uFF09
  agentbell-qoder mcp                      \u542F\u52A8 MCP stdio \u670D\u52A1\u5668\uFF08\u914D\u5BF9\u4E8C\u7EF4\u7801 / \u72B6\u6001\u5DE5\u5177\uFF09
  agentbell-qoder pair [--ttl 300] [--json] \u663E\u793A\u624B\u673A\u914D\u5BF9\u4E8C\u7EF4\u7801\uFF08\u5FC5\u8981\u65F6\u81EA\u52A8\u542F\u52A8 linkd\uFF09
  agentbell-qoder status [--json]          \u67E5\u770B linkd \u4E0E\u914D\u5BF9\u72B6\u6001
  agentbell-qoder serve [--port 47820]     \u524D\u53F0\u8FD0\u884C\u5171\u4EAB linkd
  agentbell-qoder --version | --help

Environment:
  AGENTBELL_HOME                 AgentBell \u6570\u636E\u76EE\u5F55\uFF08\u9ED8\u8BA4 ~/.agentbell\uFF09
  AGENTBELL_QODER_CLI_ENTRY     \u81EA\u5B9A\u4E49\u5171\u4EAB linkd \u7684\u542F\u52A8\u5165\u53E3\uFF08\u6D4B\u8BD5\u7528\uFF09`;
function parseCommandLine(argv) {
  const positionals = [];
  const flags = /* @__PURE__ */ new Map();
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq >= 0) {
        flags.set(arg.slice(0, eq), arg.slice(eq + 1));
      } else {
        const value = argv[index + 1];
        if (value !== void 0 && !value.startsWith("--")) {
          flags.set(arg, value);
          index += 1;
        } else {
          flags.set(arg, true);
        }
      }
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, options: { flags } };
}
function print(value) {
  process.stdout.write(typeof value === "string" ? `${value}
` : `${JSON.stringify(value, null, 2)}
`);
}
function parseTtl(options) {
  const raw = options.flags.get("--ttl");
  if (raw === void 0) return void 0;
  if (raw === true) throw new Error("--ttl \u9700\u8981\u4E00\u4E2A\u79D2\u6570");
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 10) throw new Error("--ttl \u9700\u8981 10\u20133600 \u7684\u79D2\u6570");
  return Math.min(3600, Math.floor(parsed));
}
async function cmdPair(dataDir, options) {
  const ttlSeconds = parseTtl(options);
  const pairing = await createPairingWindow({
    dataDir,
    ...ttlSeconds !== void 0 ? { ttlSeconds } : {}
  });
  if (options.flags.has("--json")) {
    print(pairing);
    return 0;
  }
  print("\u7528 AgentBell \u624B\u673A\u7AEF\u626B\u63CF\u4E8C\u7EF4\u7801\uFF08\u4EC5\u672C\u7A97\u53E3\u5185\u6709\u6548\uFF09\uFF1A");
  await new Promise((resolveQr) => {
    import_qrcode_terminal.default.generate(pairing.qr_payload, { small: true }, (qr) => {
      process.stdout.write(`${qr}
`);
      resolveQr();
    });
  });
  print(`\u4E3B\u673A: ${pairing.host_name} (${pairing.host_id})`);
  print(`\u5730\u5740: wss://${pairing.lan_host}:${pairing.lan_port}/agentbell/v1`);
  print(`\u6709\u6548\u671F\u81F3: ${new Date(pairing.expires_at).toLocaleString("zh-CN", { hour12: false })}`);
  print("\u7A97\u53E3\u4E00\u6B21\u6027\u4F7F\u7528\uFF1B\u8BF7\u5728\u624B\u673A\u4E0A\u6838\u5BF9\u4E3B\u673A\u540D\u540E\u786E\u8BA4\u3002DSH \u4E0E Qoder \u4F1A\u5171\u7528\u8FD9\u4E2A\u624B\u673A\u7ED1\u5B9A\u3002");
  return 0;
}
async function cmdStatus(dataDir, options) {
  const status = await currentHostStatus(dataDir);
  if (options.flags.has("--json")) {
    print(status);
    return status ? 0 : 1;
  }
  if (!status) {
    print("AgentBell linkd \u672A\u8FD0\u884C\u3002\u5728 Qoder \u4E2D\u6253\u5F00 /agentbell-pair\uFF0C\u6216\u8FD0\u884C `agentbell-qoder pair` \u4F1A\u81EA\u52A8\u542F\u52A8\u3002");
    return 0;
  }
  print(statusSummary(status));
  return 0;
}
async function cmdServe(dataDir, options) {
  let port;
  const rawPort = options.flags.get("--port");
  if (rawPort !== void 0) {
    if (rawPort === true) throw new Error("--port \u9700\u8981\u7AEF\u53E3\u53F7");
    const parsed = Number(rawPort);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 65535) throw new Error("--port \u9700\u8981 1\u201365535 \u7684\u6574\u6570");
    port = parsed;
  }
  const daemon = await LinkdDaemon.start({ dataDir, ...port !== void 0 ? { portOverride: port } : {} });
  const status = daemon.status();
  print(`AgentBell linkd \u5DF2\u542F\u52A8: host=${status.host.host_id} data=${dataDir}`);
  if (status.lan.enabled) print(`LAN: ${status.lan.wss_url}`);
  else print("LAN \u672A\u542F\u7528\uFF08\u68C0\u67E5 ~/.agentbell/config.json\uFF09");
  const shutdown = async () => {
    await daemon.stop();
    process.exit(0);
  };
  process.once("SIGINT", () => void shutdown());
  process.once("SIGTERM", () => void shutdown());
  await new Promise(() => {
  });
  return 0;
}
async function main() {
  const argv = process.argv.slice(2);
  const command = argv[0];
  if (!command || command === "--help" || command === "-h" || command === "help") {
    print(HELP);
    return 0;
  }
  if (command === "--version" || command === "-v") {
    print(`agentbell-qoder ${VERSION}`);
    return 0;
  }
  const { positionals, options } = parseCommandLine(argv.slice(1));
  const dataDir = resolveDataDir();
  switch (command) {
    case "hook": {
      await runHookFromStdin(positionals[0] ?? process.env.QODER_HOOK_EVENT);
      return 0;
    }
    case "mcp": {
      await runMcpServer();
      return 0;
    }
    case "pair":
      return cmdPair(dataDir, options);
    case "status":
      return cmdStatus(dataDir, options);
    case "serve":
      return cmdServe(dataDir, options);
    case "doctor": {
      const entry = qoderCliEntry();
      print({
        version: VERSION,
        node: process.version,
        platform: process.platform,
        arch: process.arch,
        data_dir: dataDir,
        cli_entry: entry,
        cli_entry_exists: existsSync8(entry),
        linkd_running: Boolean(await currentHostStatus(dataDir))
      });
      return 0;
    }
    default:
      throw new Error(`\u672A\u77E5\u547D\u4EE4: ${command}

${HELP}`);
  }
}
main().then((code) => {
  if (code !== 0) process.exitCode = code;
}).catch((error) => {
  process.stderr.write(`agentbell-qoder: ${error instanceof Error ? error.message : String(error)}
`);
  process.exitCode = 1;
});
