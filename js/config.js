/* ============================================================
 * HYOJ 配置文件
 * - judgeUrl：评测接口地址（默认使用 Judge0 官方免费接口）
 * - languages：支持的编程语言（ID 为 Judge0 语言编号）
 * - templates：各语言的代码模板（key 为语言 ID）
 * ============================================================ */
window.OJ_CONFIG = {
  judgeUrl: "https://ce.judge0.com",

  // 如果未来官方接口要求 API 密钥，在这里填写即可（可选）
  authToken: "",

  // 部署的 GitHub 仓库（公开信息，不是密钥）。
  // 登录时会从这里拉取最新账号数据，避免"刚注册却登录不上"；
  // 换仓库部署时记得修改这里。
  repo: { owner: "Han24666", repo: "HYOJ", branch: "main" },

  pollIntervalMs: 1200,   // 轮询评测状态的间隔
  pollTimeoutMs: 90000,   // 单个测试点等待上限

  languages: [
    { id: 50, name: "C (GCC 9.2)" },
    { id: 54, name: "C++ (G++ 9.2)" },
    { id: 71, name: "Python 3" },
    { id: 62, name: "Java (OpenJDK 13)" },
    { id: 93, name: "JavaScript (Node.js 18)" }
  ],

  templates: {
    50: '#include <stdio.h>\n\nint main(void) {\n    // 在此编写代码\n    return 0;\n}\n',
    54: '#include <iostream>\nusing namespace std;\n\nint main() {\n    // 在此编写代码\n    return 0;\n}\n',
    71: '# 在此编写代码\n',
    62: 'import java.util.Scanner;\n\npublic class Main {\n    public static void main(String[] args) {\n        Scanner sc = new Scanner(System.in);\n        // 在此编写代码\n        sc.close();\n    }\n}\n',
    93: '// 在此编写代码\n'
  }
};
