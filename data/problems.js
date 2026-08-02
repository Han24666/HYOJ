/* 数据文件：题目（含测试点）
 * 可在管理后台添加/删除，或手动编辑本文件后推送到 GitHub。
 * 配置 GitHub 同步后，后台的改动会自动提交到本文件。 */
window.OJ_DATA = window.OJ_DATA || {};
window.OJ_DATA.problems = [
  {
    "id": "P1001",
    "title": "A+B 问题",
    "difficulty": "入门",
    "timeLimit": 1,
    "memoryLimit": 128,
    "description": "给定两个整数 `a` 和 `b`，计算它们的和 `a + b`。",
    "inputFormat": "一行，包含两个整数 `a` 和 `b`，用空格分隔。",
    "outputFormat": "输出一个整数，表示 `a + b` 的结果。",
    "hint": "注意使用 64 位整数（C/C++ 用 long long，Java 用 long），避免溢出。",
    "samples": [
      {
        "input": "1 2",
        "output": "3"
      }
    ],
    "testCases": [
      {
        "input": "1 2",
        "output": "3"
      },
      {
        "input": "-5 8",
        "output": "3"
      },
      {
        "input": "0 0",
        "output": "0"
      },
      {
        "input": "123456789 987654321",
        "output": "1111111110"
      }
    ]
  },
  {
    "id": "P1002",
    "title": "奇偶判断",
    "difficulty": "入门",
    "timeLimit": 1,
    "memoryLimit": 128,
    "description": "输入一个整数 `n`，如果它是偶数，输出 `even`；否则输出 `odd`。",
    "inputFormat": "一行，一个整数 `n`。",
    "outputFormat": "输出 `even` 或 `odd`。",
    "hint": "负数也可以判断奇偶。Python 中 `n % 2` 对负数会得到 `-1`，可用 `(n % 2 + 2) % 2` 处理。",
    "samples": [
      {
        "input": "4",
        "output": "even"
      }
    ],
    "testCases": [
      {
        "input": "4",
        "output": "even"
      },
      {
        "input": "7",
        "output": "odd"
      },
      {
        "input": "0",
        "output": "even"
      },
      {
        "input": "-3",
        "output": "odd"
      },
      {
        "input": "-8",
        "output": "even"
      }
    ]
  },
  {
    "id": "P1003",
    "title": "阶乘",
    "difficulty": "简单",
    "timeLimit": 1,
    "memoryLimit": 128,
    "description": "输入一个整数 `n`（`0 ≤ n ≤ 12`），输出 `n!`，即 `1 × 2 × … × n`。规定 `0! = 1`。",
    "inputFormat": "一行，一个整数 `n`。",
    "outputFormat": "输出一个整数，表示 `n!` 的值。",
    "hint": "可以用循环累乘，注意 `0! = 1`。",
    "samples": [
      {
        "input": "5",
        "output": "120"
      }
    ],
    "testCases": [
      {
        "input": "0",
        "output": "1"
      },
      {
        "input": "1",
        "output": "1"
      },
      {
        "input": "5",
        "output": "120"
      },
      {
        "input": "10",
        "output": "3628800"
      },
      {
        "input": "12",
        "output": "479001600"
      }
    ]
  }
];
