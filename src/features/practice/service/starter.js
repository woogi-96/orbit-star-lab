// 우기가 Colab에서 여는 연습 노트북. 제목·할 일·빈 코드 칸만 있고 답은 없다.
const LOAD = (name) => `# 처음 한 번 실행하고, 파일 선택 창이 뜨면 「${name}」을 골라 주세요
import glob
import numpy as np
import pandas as pd
import matplotlib.pyplot as plt

if not glob.glob("*.csv"):
    from google.colab import files
    files.upload()

df = pd.read_csv(glob.glob("*.csv")[0])
print(df.shape)
df.head()`;

const FONT = `# 그래프의 한글이 깨지지 않게 하기
!apt-get -qq install -y fonts-nanum > /dev/null
import matplotlib.font_manager as fm
for path in glob.glob("/usr/share/fonts/truetype/nanum/*.ttf"):
    fm.fontManager.addfont(path)
plt.rc("font", family="NanumGothic")
plt.rc("axes", unicode_minus=False)`;

export function starterNotebook(week, plan) {
  let n = 0;
  const id = () => `practice-${++n}`;
  const text = (source) => ({ cell_type: "markdown", id: id(), metadata: {}, source });
  const code = (source) => ({ cell_type: "code", execution_count: null, id: id(), metadata: {}, outputs: [], source });
  const cols = plan.cols.map((c) => `| ${c.name} | ${c.note} |`).join("\n");
  return {
    cells: [
      text(
        `# ${week.label} 연습 · ${week.title}\n\n${week.goal}\n\n**데이터:** ${plan.about}\n\n| 열 | 내용 |\n|---|---|\n${cols}`,
      ),
      code(LOAD(plan.data)),
      code(FONT),
      ...week.tasks.flatMap((t, i) => [
        text(`## ${i + 1}. ${t.do}\n\n쓸 코드: \`${t.use}\``),
        code("# 여기에 코드를 써 보세요\n"),
        text("**해석:** "),
      ]),
      text("## 오늘 알게 된 것\n\n- "),
    ],
    metadata: {
      kernelspec: { display_name: "Python 3", language: "python", name: "python3" },
      language_info: { name: "python" },
    },
    nbformat: 4,
    nbformat_minor: 5,
  };
}
