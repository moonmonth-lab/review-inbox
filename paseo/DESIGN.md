---
version: alpha
name: review-inbox for Paseo
description: The review inbox as folding rows in Paseo's Explorer and on its own screen, with a count in the sidebar, drawn with Paseo's own theme so it sits beside Files and Changes as one of them.
colors:
  surface0: "#181b1a"
  surface1: "#1e2120"
  surface2: "#272a29"
  border: "#252b2a"
  foreground: "#e6e8ee"
  foregroundMuted: "#8f96a3"
  accent: "#20744a"
  accentForeground: "#ffffff"
  statusWarning: "#d29922"
  statusSuccess: "#3fb950"
  statusDanger: "#f0726a"
typography:
  name:
    fontFamily: Paseo UI
    fontSize: 13px
    fontWeight: 600
    lineHeight: 1.45
  body:
    fontFamily: Paseo UI
    fontSize: 13px
    fontWeight: 400
    lineHeight: 1.45
  small:
    fontFamily: Paseo UI
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.4
  small-strong:
    fontFamily: Paseo UI
    fontSize: 12px
    fontWeight: 600
    lineHeight: 1.4
rounded:
  group: 10px
  control: 8px
  flag: 4px
spacing:
  panel: 16px
  panel-compact: 12px
  row: 10px
  gap: 6px
  target: 32px
  target-compact: 44px
components:
  group:
    backgroundColor: "{colors.surface1}"
    textColor: "{colors.foreground}"
    typography: "{typography.name}"
    rounded: "{rounded.group}"
  detail-label:
    textColor: "{colors.foreground}"
    typography: "{typography.small-strong}"
  rerequest-flag:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.foreground}"
    typography: "{typography.small}"
    rounded: "{rounded.flag}"
  row-open:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.foreground}"
    typography: "{typography.body}"
    padding: "{spacing.row}"
  row-name:
    textColor: "{colors.foreground}"
    typography: "{typography.name}"
  row-where:
    textColor: "{colors.foregroundMuted}"
    typography: "{typography.small}"
  divider:
    backgroundColor: "{colors.border}"
    height: 1px
  approved:
    textColor: "{colors.statusSuccess}"
    typography: "{typography.small-strong}"
  tab-on:
    backgroundColor: "{colors.surface2}"
    textColor: "{colors.foreground}"
    typography: "{typography.small-strong}"
    rounded: "{rounded.control}"
    height: "{spacing.target}"
  button-main:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accentForeground}"
    typography: "{typography.small-strong}"
    rounded: "{rounded.control}"
    height: "{spacing.target}"
  button:
    backgroundColor: "{colors.surface0}"
    textColor: "{colors.foreground}"
    typography: "{typography.small}"
    rounded: "{rounded.control}"
    height: "{spacing.target}"
  waiting-long:
    textColor: "{colors.statusWarning}"
    typography: "{typography.small-strong}"
  waiting-too-long:
    textColor: "{colors.statusDanger}"
    typography: "{typography.small-strong}"
  impact-warning:
    textColor: "{colors.statusWarning}"
    typography: "{typography.body}"
  auto-suggestion:
    textColor: "{colors.accent}"
    typography: "{typography.small}"
  auto-request-changes:
    textColor: "{colors.statusDanger}"
    typography: "{typography.small}"
  auto-approve:
    textColor: "{colors.statusSuccess}"
    typography: "{typography.small}"
  next-step:
    textColor: "{colors.foreground}"
    typography: "{typography.small-strong}"
  fact-chip:
    backgroundColor: "{colors.surface0}"
    textColor: "{colors.foregroundMuted}"
    typography: "{typography.small}"
    rounded: "{rounded.flag}"
  fact-chip-blocking:
    backgroundColor: "{colors.surface0}"
    textColor: "{colors.statusDanger}"
    typography: "{typography.small}"
    rounded: "{rounded.flag}"
---

# review-inbox for Paseo

## Overview

The inbox reads like a mail list in a narrow side panel: one line per pull request, the oldest wait in colour, and only the row you press unfolded. It is the mod's review tab, My work tab and Browse tab (variant B, folding rows, picked on 2026-11-28) drawn as Paseo draws its own panels. The rules are in `docs/design-reference/paseo/README.md`.

## Colors

Paseo theme keys only; the hex values above are Paseo's default dark theme as the app drew it on 2026-11-28, shown for reference. Code reads `theme.colors`, so light, dark and plugin themes follow the person's setting.

- **statusWarning:** a request waiting 3 days or more, an impact line marked as a risk, a review running, a pending review that new commits left stale, a card's confirm question and a write GitHub refused; on my PR a conflict, a branch behind, a reviewer fixed but not asked again, CI failing only on known base failures.
- **statusDanger:** a request waiting 14 days or more, an auto review suggesting changes, a failed auto review; on my PR an unanswered P0-P2 finding and failing CI.
- **statusSuccess:** my PR ready to merge, a reviewer who approved, an auto review suggesting approval, a card's write that went through.
- **accent:** my note above a row's name, the ● before a row that changed since the inbox was last closed, the workspaces working on an open row, an unread notification's dot, a saved search's link to the rest on GitHub, the main button on each row, the post an auto review suggests, the auto review's comment suggestion, the edge of the open or picked row, and the chosen tab's border.
- **foreground:** names, summaries, group headers and the detail's labels; **foregroundMuted:** where a row is from, an open row's labels, comments and base, counts with nothing urgent, tabs not chosen.
- A row or a section that needs me soon carries its tag's colour twice more: a dot before where the row is from, and the section's count on the desk's left column takes the colour of its most urgent row.
- **surface0** the panel, **surface1** groups, **surface2** an open row and the chosen tab; **border** group edges and row dividers.

## Typography

Paseo's UI font. Weight marks a row's name, group headers, the detail's labels, the chosen tab and a wait long enough to colour; nothing is monospaced. The mod's words are kept (n일째, 재요청, 지난 내 리뷰 이후, 세션에서 다듬기) so the mod and the plugin read the same.

## Layout

One column. A head line (when it was fetched, whether an auto review runs, the refresh button and the settings gear), the search field on its own line under it (beside the status on the desk), ✓ Nothing needs you in success colour when the band would count nothing, This repo and All when the Explorer panel's tabs mix its workspace's repository with others, three tabs side by side, a toolbar, then the groups. The toolbar stays put while the list scrolls: across the panel, and atop the middle (list) column on the desk. It holds All actions on the left and the ⇅ order and display buttons on the right; each opens a menu over the list, never a row that pushes it down. The same view fills the Explorer panel and the full screen; the screen's own header names it, so the view has no title of its own. Buttons and tabs are 32 points high, 44 on phones and narrow windows (`layout.compact`).

## Elevation & Depth

None. Hierarchy comes from groups, the open row's surface and weight, not shadows.

## Components

- **Tabs:** 리뷰 대기 n, 내 작업 n and 둘러보기 n (its unread notifications), each a bordered control; the chosen one on surface2 with an accent border.
- **Groups:** a bordered rounded box per kind, headed by its name and count in foreground and the name's weight, the same words on the panel and on the desk: auto reviews posted by themselves (자동 리뷰 완료, each with its verdict as the tag and 모두 확인 under them), in progress in a session, direct requests, team requests, drafts; on My work, under the heading My PRs n, my PRs in progress in a session, then by whose turn it is (my turn, ready to merge, reviewers' turn, drafts), and under the heading Assigned & mentioned n, the issues assigned to me, those mentioning me, and mentions of my work elsewhere; a list with nothing in it says so in muted text. A request or PR of mine whose head branch a Paseo workspace has checked out goes to the first group, drafts too.
- **This repo:** in the Explorer panel, rows from its workspace's repository (the one the Repository folders setting sends to the workspace's folder or the main checkout it is a worktree of, else the one its git remotes name; never one guessed from a folder's name) come first in every group. While the tabs also hold other repositories, those rows carry `· this repo` after where they are from, and two buttons above the tabs, This repo n and All n, the chosen one in the main style, narrow the tabs or show everything again; Browse keeps every row. The screen belongs to no workspace and has neither.
- **Row, folded:** a dot in the tag's colour when it needs me soon, then a small accent ● when the row changed since the inbox (panel or screen) was last closed, nothing before its first close, where it is from (repo #n, team) and re-request as a small flag on the left and the tag on the right with a chevron; the name in two lines at most; one line of summary, or of what changed since my last review.
- **Row, open:** on surface2 with a 3-point accent edge on the left, which also marks the desk's picked row; first, in accent, the workspaces working on it, then muted its labels (two and how many more), its comment count and `→ base` for a PR not targeting the default branch; summary, why and impact with risks in warning colour and a ⚠, then author and size with the GitHub link at the right, the auto review line, and the buttons.
- **Tag:** a review request's waiting days in its age colour; my PR's age, muted; an issue's kind with how long ago.
- **My PR row:** the next step on its own line above the name, in the step's colour (blocking steps in warning or danger, merge in success, waiting muted); under the name a row of fact chips: approvals counted, the threads, CI, and a conflict or a branch behind. Reviewers are named only in the open row. A chip is bordered at the flag radius; only a blocking chip takes the danger border, and a chip that needs nothing stays muted. The open row lists each reviewer, the merge rule's conditions met (✓) or not (✗), and CI with the branch.
- **Auto review line:** a dot and the mod's wording: waiting to settle, queued, running, the verdict it suggests with the findings by severity and its tokens, new commits since my pending review, or why it failed. The line takes the verdict's colour: changes in danger, approval in success, a comment in accent; a running review and a stale one in warning, a failure in danger. Under a finished review, muted and one line each, its top three findings as severity · file:line · first line; severities everywhere take the names the Severity names setting gives.
- **Permission requests:** a group atop To review, shown only while a reviewer's run request waits, its header counting them. A row reads like a review card: where it is from and the title, with Outside the team as a statusWarning tag when GitHub does not call the author an owner, member or collaborator. Opened, it shows the head commit and author in muted text, a muted line saying the request below is the reviewer's own words that the pull request can influence, the request's what and why in foreground, then Grant (main), Deny and Open on GitHub. Under the rows, two buttons, Grant all (main) and Deny all, with no menu since there are only these two: Grant all opens a modal listing each pull request it lets run (repository and number, short head, author, Outside the team in statusWarning on the right) above Cancel and the main Grant all · N; Deny all applies at once. The card's own auto review line says it waits for permission, in warning tone.
- **Buttons:** the main one first (Claude에게 리뷰, as the drawer names it, 세션에서 다듬기 when my pending review exists, the next task on my PR or issue, or 머지 on my PR ready to merge, which fills the agent's prompt and never merges by itself; with the Review button setting on Open a workspace and the app able to open one, the main button on a review request with no pending review of mine instead asks the server for a workspace on the PR with a Claude coordinator that starts the review itself, then shows that agent, and its label takes a … while the server answers); a button whose request the composer already holds reads 추가됨 in the plain style; a next task has its folder beside it, muted and small (이 폴더, ~/… 위치, 로컬 클론 없음); then GitHub에서 열기 on the pending review's files when it exists, then 메모, 지우기 once the row has a note, 숨기기, and 작업 when the row's kind has card buttons; the GitHub link sits at the right edge. 작업 opens one row of those buttons under them, one row at a time across the list, each filling its request into the agent's prompt, except a review button of mine that says `"opens": "workspace"` in actions.json, which starts a review workspace as the main button does and is left out where the app cannot open one. All actions only ever fill.
- **All actions:** an outlined button in the toolbar, 전체 작업 (n) with a list icon and a chevron, shown while there are ready requests (the review tab's, or the search results'). Its menu holds Claude에게 리뷰 and the review card buttons. A press asks first in a modal titled with the action: what it does and that sending stays mine, where the requests go (the agent on screen, or a new agent opened in a named folder), the skill and the pending reviews it refines for Claude에게 리뷰, every pull request it covers, then Cancel and the main-style 입력창에 넣기 · n건. Confirmed, it fills its request for every ready request at once, drafts and rows put away left out.
- **Menus:** anchored under their button on a wide window, with a hairline border on surface2 and no shadow; a press outside closes one. A phone, a narrow window or native shows the same rows in a bottom sheet. Rows are 30 points high, 44 on phones; a check column, drawn with the Check icon, lines the labels up in a menu that has checks.
- **Model picker:** a model setting is a row naming what it runs on now (Auto naming its pick, or the model and its thinking level) with Change; Change opens a modal. Auto comes first, with its pick and why, and a warning line for providers passed over because their usage ran out. Then each provider's models under the provider's name and its usage left (warning at 20%, danger at 5%), the provider's default marked 추천/Recommended and each model's one-line description; a model the setting cannot take is dimmed with why. Providers that are off or not ready follow, dimmed, with where to fix them. The picked model's thinking levels are chips, pinned with Cancel and the main-style Apply below the list, which scrolls on its own, so neither is scrolled to.
- **Settings screen:** four sections in the order the inbox is set up and used. Review inbox (the same name as the menu): GitHub account (a choice of the accounts gh is signed in to, gh's active one first, an account no longer signed in kept and marked; a text field while gh lists none), search scope (a row naming its qualifiers; its modal builds them as conditions: label, organization, repository, author, draft, or other qualifiers as typed, each is or is not with its values as chips, suggested from the cards on the lists and the account's organizations, an included label or organization taking any of its values and an excluded one none, with the GitHub search it makes shown above Apply) and language. Auto review: its switch first, and only while it is on (off, no review runs at all) the reviewers, what a finished review becomes, reviews a day, tools, Skip approvals, the second reviewer and my words to the reviewer (a box several lines tall, the card's full width); Set up with Claude is a small button beside the section title. Cards and agents: direct GitHub actions, the model for new agents, the review skills auto reviews and Review with Claude share (a row naming them; its picker searches the installed skills, has All and Picked tabs, groups them by source, my own then each plugin, each group folding and counting its picked ones, keeps a named one no longer installed picked in its own group, and pins the picked ones as removable chips above Apply, which counts them), repository folders (one row counting the repositories on the lists by Auto, picked and not found; its modal searches them with All, Not found and Picked tabs, opening on Not found when any is, and a repository opened there picks Auto, the Paseo project whose git remote names it, another Paseo project or a typed folder, saving only that repository's own entry, with Back to the list) and the card buttons as one row with Add a button and Add a saved search beside it. Every picker keeps its list scrolling above a pinned footer of Cancel and Apply. Advanced, folded, its folded row naming what is inside and how many settings moved off their default; open, it holds List (review scope, built as the search scope is, default search, refresh, unchanged re-requests, the typed repository folder rules such as `owner/*`, one a line in a box several lines tall) and Auto review tuning (wait after the last commit, large PRs, earlier requests, turns, severity names as four fields, blocker to nit, each showing the language's own name until filled and keeping it when left empty, and rule files, one path a line in a box several lines tall) under small captions. Every hint is one short line. Choices and switches save at once; a section whose text field changed shows Unsaved changes with Save at its end, and nothing when none did.
- **Tools setting:** two options: reading only, and every tool for a review I start. A review that starts by itself always reads only. Under it, shown only while the tools are not reading only, the Skip approvals switch: turning it on opens a modal before anything is saved, with what it lets a pull request do (any command without asking, the network and what my accounts reach, a pull request steering it), how to turn it back, then Cancel and the agree button filled with statusDanger; Cancel keeps the setting as it was, and turning it off saves at once.
- **Toolbar buttons:** tinted on hover and filled with surface2 while their menu is open. A setting moved off its default shows as an accent dot on the icon, never as a recoloured icon, and the order names itself beside the ⇅ icon.
- **Card button warnings:** an actions.json entry left out, or a kind of row with more than 20 buttons, in warning colour under the tab's lists, with a muted line pointing to Card buttons in the settings.
- **Card writes:** a row under the buttons, the mod's card row. On a finished review: 코멘트로 게시, 게시하고 승인, 게시하고 변경 요청 and 버리기, the post the review suggests in the main style; on a stale one 다시 리뷰 and 버리기; on a failed run 다시 시도; on a card auto review left alone a start by hand. With GitHub 직접 실행 on: 승인 on a review request without my pending review, 리뷰 준비 완료, 브랜치 업데이트 and 실패한 CI 다시 실행 on my PR, 나에게 할당 on an issue that mentions me, then 되돌리기 for 10 s after an assign. A post, a discard, a review again, an approve, a ready or a branch update turns the row into its question in warning colour, naming the PR and the account, over Cancel and the main-style confirm; left alone it goes back after 10 s. Below, the write's progress muted, then ✓ and what was done in success colour, or why GitHub refused it in warning colour.
- **Note:** my note and the day its snooze ends (메모: …, 12/8까지 미룸) on its own line above the row's name in accent, small, on the folded row, the open row and the desk's detail. 메모 opens the editor under the buttons: a bordered field on surface0, then 저장 in the main style, 내일까지 미루기, 다음 주까지 미루기 and 취소. A snoozed or hidden row leaves its group until its day or its news; the muted "숨김 n · 모두 보기" under the tab's groups brings back that tab's rows and ends their snoozes.
- **Browse:** the heading 저장한 검색, then one group per saved search headed by its name and GitHub's count (… until read), whose rows are the newest matches with author and age as the tag; a search with no row keeps its group with a muted 불러오는 중…, 찾은 항목이 없습니다 or, in warning colour, why it failed, and one with more matches ends in an accent link to the rest on GitHub. Then the heading GitHub 알림 n and one group per reason, each row a notification with an accent dot while unread; opened, it offers 완료 and 구독 해제, which turn the row's line into 완료함 or 구독 해제함 with 되돌리기 for 10 s, and the GitHub link at the right edge; a refusal shows in warning colour under the buttons. No access, a failed read and searches past 15 are warning lines under their list. On the desk the left column carries both headings over their sections, a saved search counting GitHub's total.
- **Search:** the drawer's search field, in the panel, on the desk and on a phone, the drawer's placeholder, starting with the Default search setting's text each time the panel or the screen opens, looks through To review and My work and lists the matching rows: on the desk in one list, in the folding list in a group per tab with All actions over the ready requests above them, the auto review line, This repo and the tabs set aside meanwhile; a row I hid or snoozed carries a muted 숨김 line above where it is from, and nothing matching shows the drawer's empty text.
- **Auto review line:** a bordered row above the tabs: a dot (success while on, warning and breathing while a review runs, muted while off), then on or off, the reviewer's model and today's count against the daily limit, with the mod's 자동 리뷰: 켜짐 / 꺼짐 switch on the right, in the main style while on. Turning it on puts the mod's question and 켜기 in the row's place, in warning, going back by itself after 10 s as a card's confirm does. Under the head, small, the drawer band's line: the request under review with its minutes in warning, else the next one to start muted, and how many more wait. It folds open to the options it runs with, Open settings and Claude와 같이 정하기; a gear beside refresh opens the settings as well.
- **Display preferences:** the sliders button in the toolbar opens a menu that stays open while parts change: Simple and Full, checked when they match, then below a line one row per part (summary, why and impact, labels and comments, CI and threads, author and size), checked while shown. A press saves at once to the plugin's settings; hidden parts leave folded and open rows alike, and the row's name, next step and buttons always stay.
- **Sidebar row:** 리뷰 인박스 with a count badge of what the drawer's band counts (review requests, my PRs that are my turn, saved searches counted in the band) in one number, coloured by the oldest wait, read out as the band's words with auto-reviewed n after them, which the number leaves out as the band counts only what needs me; a count that goes down flashes it in success colour for a moment, not at all with Reduce Motion on. It opens the screen.
- **Order:** the ⇅ button in the toolbar opens a menu: 기본 순서, 최근 업데이트 순, 크기 순 (on To review only) and 저장소·작성자별, the one in use checked; a press reorders every group but Auto review done and closes the menu.
- **Notices:** the drawer's toasts as device notices on Paseo 0.18 or later, in-app toasts before it: a new request, news on my PRs (new review, my turn, Ready to merge), a new assignment, mention or reference, a finished auto review, and a row back from its snooze with its note. At most three of a kind, then one with how many more; the daemon's first look after a restart sums up in one; drafts, the first fetch after install and a row unsnoozed by hand raise none. Pressing one opens the screen on that row's tab, the row open and flashed; a count opens the screen as it was.

## Do's and Don'ts

- Do move with meaning and briefly: a fold grows and shrinks over about 220 ms with a fading body and a turning chevron, a picked row or a new tab fades up 6 points, a press dips the control a few percent and springs back, hovered rows tint, a running auto review's dot breathes, and a request opened from a notice flashes twice in the accent. Every motion decelerates, and with Reduce Motion on every change lands at once.
- Do use Paseo theme keys and Paseo's own parts (Icon, SidebarRow, Loading, toasts); never a literal colour.
- Do fill the agent's prompt and leave sending to the person; never send for them. The one exception is a review button that opens a workspace: the person's press is the send, the request goes in the new coordinator's first turn, and nothing is sent again to a coordinator that is still alive.
- Do make a review workspace in one place only, the server's review gate, which reads the workspaces' own metadata for what is there, so a second press, a press from another window and a retry after a failure end in open, add or stale, never a second workspace. Archiving a review workspace is the person's.
- Do show the loading state, the error line or the empty text rather than a count that may be wrong.
- Don't bring the terminal's marks: bracket buttons, a left-edge bar coloured by the wait, full URLs in the text. The left edge carries only the accent of the open or picked row.
- Don't add the review lock here; it is left for later.
