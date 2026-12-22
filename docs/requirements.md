# Requirements

Source: the owner's brief, 2026-12-21. The original text is kept verbatim at the bottom; the
breakdown above it is the working interpretation. If they disagree, the original wins.

## Who
Single user (the owner). Not a public product.

## Core flow
The owner enters a topic or research question. The site produces a structured literature review
for it, in four parts:

1. **Foundations / classic papers**: the field's seminal work; what the field first asked; the key
   foundational findings later research builds on.
2. **Recent high-quality research (last 5–10 years)**: preferably from reputable, well-known
   journals. For each line of work: new ideas/findings, **limitations**, and **proposed future
   directions**. Bonus: **cross-disciplinary angles** (e.g. coral conservation seen from ecology,
   animal behaviour, microbiology, biochemistry, biogeography, even education or the arts).
3. **Synthesis**: main findings; which studies agree, disagree, complement or contradict each other;
   which conclusions lack evidence; the main methods and tools used.
4. **Outline / summary**: an outline summarising all of the above, as a table and/or mind map.

## Presentation
- Every step clearly visual: tables, highlighted keywords, marked key papers. Readability first;
  no walls of text.
- Each topic lives in its own **tab**.
- **History persists**: reopening the site shows every topic reviewed before; nothing is lost.

## Hard constraints
- **Free** to run.
- **Every cited paper shows its source** (journal, year, DOI/link).
- **No fabricated papers, ever.** Every citation must be a real, published, peer-reviewed paper.
  Design implication: papers must come from a bibliographic database (never from the LLM's memory),
  and the LLM may only cite papers from that retrieved set, checked in code.

## Original brief (verbatim)

> 我想寫一個免費網站 可以搭載AI工具 主要用途是幫我查找論文（相當於為我感興趣的課題寫一個文獻綜述）
> 首先我給它一個感興趣的課題/問題
> 它會幫我：
> 1查找這個領域的經典論文 總結這個領域最早在問什麼 有什麼重要的基礎發現（給後續研究提供基底的那種）
> 2.查看近五到十年的高質量研究 最好來源於認受性高的知名期刊 查找這個領域最新的進展 有什麼新的觀點/發現 以及這些研究的limitation是什麼 提出的後續可能研究方向是什麼 如果有不同領域/不同方向的切入點更佳 eg同樣是保育珊瑚 生態學 animal behaviour 微生物學 Biochemical biogeography甚至教育界/藝術界等不同領域怎麼看
> 3.整合現有研究 列出有哪些重要/主要發現 哪些研究得出相似結論 哪些得出不同結論 哪些互相補充 哪些互相矛盾 有什麼證據不足的結論 主要使用什麼研究方法/工具
> 4.列出一個大綱 總結以上發現 可以綜合成一個表格或mindmap等
> 以上的步驟都要清晰可視化 可以適當使用表格等方式簡化視覺效果 可以標記關鍵字/關鍵研究 重點是可讀性 不要一大坨文字
> 引用的每一篇論文都標記出處 絕對絕對不能產出虛假論文 一定一定是真實發表通過同行review的專業學術研究
> 每一個課題分開成一個tab避免混亂 並且每次打開網頁都能獲取之前整理過的課題 不會丟失歷史紀錄和資料
