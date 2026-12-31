# CLAUDE.md — Website kiểm soát tiến độ thi công (project-cong-trinh)

Đọc file này trước khi sửa bất cứ thứ gì trong repo.

## Mục đích

Website **so sánh tiến độ thực tế với tiến độ kế hoạch** cho **nhiều dự án xây dựng cùng lúc**,
để phát hiện sớm và **dự đoán trễ** của từng dự án.

Phạm vi **chỉ có tiến độ**. KHÔNG làm: hồ sơ nghiệm thu, QAQC, đệ trình vật tư / shop drawing, thanh toán.
Riêng **giá trị sản lượng theo BOQ** (lũy kế, theo tháng, file Excel theo form BOQ) được làm (người dùng đồng ý 29/11/2026); hồ sơ thanh toán (tạm ứng, giữ lại, đợt thanh toán) vẫn ngoài phạm vi.
Yêu cầu nào thuộc các mảng đó → nhắc người dùng là ngoài phạm vi, không tự làm.

- Người dùng chính: Nguyễn Đại Đức (trợ lý giám đốc dự án bên tổng thầu) — admin, theo dõi và báo cáo tất cả dự án cho giám đốc.
- Kỹ sư hiện trường: cập nhật số liệu thực tế của dự án được giao (tick căn trên mặt bằng, số cọc).
- Admin tự nhập **tổng công nhân + thời tiết hằng ngày**. Không theo dõi kỹ sư thực tế, không theo dõi máy móc thực tế.

## Mô hình: Kế hoạch → Thực tế → So sánh → Dự báo

Mọi tính năng phải nằm ở một trong 4 bước dưới đây. Tính năng không thuộc bước nào → hỏi người dùng trước.

### 1. Kế hoạch (lập một lần khi bắt đầu dự án, có baseline)

- Lập từ **BOQ của hợp đồng**: không quá chi tiết, nhưng **đủ các đầu mục** để theo dõi và dự đoán trễ
  (thường: chuẩn bị, cọc, móng/đà kiềng, kết cấu từng tầng, xây trát, hoàn thiện, MEP, ngoài nhà, bàn giao).
- Mỗi đầu mục có: thời gian, quan hệ trước/sau, **trọng số** (giá trị BOQ hoặc tỷ trọng) để tính % toàn dự án,
  phạm vi trên mặt bằng (lô/zone/căn), và **nguồn lực kế hoạch** (nhân công, máy móc theo ngày/tuần).
- Chốt kế hoạch thành **baseline**. Mọi so sánh đều so với baseline đang áp dụng; không sửa đè baseline cũ.

### 2. Thực tế (cập nhật định kỳ từ công trường)

| Số liệu thực tế | Cách nhập hiện có / cần có |
|---|---|
| Khối lượng / % hoàn thành theo đầu mục | Tick căn trên mặt bằng (`done`, `dd`), bảng ép cọc (`piles`, `pl`), hoặc nhập `pct` |
| Ngày bắt đầu / kết thúc thực tế | `as`, `af` của từng công tác |
| Tổng công nhân thực tế + thời tiết | Hằng ngày qua nút **＋ Daily** (`daily`). `lab` theo tuần là dữ liệu cũ, chỉ dùng khi tuần đó chưa có số liệu ngày |
| Máy móc, kỹ sư thực tế | **Không theo dõi** (người dùng đã quyết định) |

### 3. So sánh (tại ngày báo cáo `info.status`)

- % kế hoạch vs % thực tế: theo đầu mục, theo zone/lô, toàn dự án; **chỉ số tiến độ = thực tế / kế hoạch**.
- Đường cong S: lũy kế kế hoạch vs thực tế theo tháng/tuần.
- Nguồn lực kế hoạch vs thực tế: nhân công, máy móc theo tuần → thấy thiếu người/thiếu máy là nguyên nhân trễ.
- Danh sách **việc trễ** (đã quá ngày bắt đầu/kết thúc kế hoạch mà chưa xong) và **việc sắp phải triển khai**.

### 4. Dự báo trễ

- Ngày hoàn thành dự báo của từng đầu mục và toàn dự án, so với baseline và với hạn hợp đồng → **số ngày trễ dự báo**.
- Cách tính phải đơn giản, giải thích được cho giám đốc: dựa trên tốc độ thực tế (năng suất đã đạt)
  áp vào khối lượng còn lại, và đường găng (CPM) hiện có.
- Cảnh báo cấp **tổng hợp nhiều dự án**: dự án nào đang/ sẽ trễ, trễ ở đầu mục nào, thiếu nguồn lực gì.

## Nguyên tắc thiết kế

- **Dùng chung cho mọi dự án.** Không hardcode tên dự án, block, lô, zone, số tầng hay đầu mục vào code.
  Cái gì khác nhau giữa các dự án phải nằm trong `json` của dự án đó.
- **Nhìn nhiều dự án một lúc.** Báo cáo / cảnh báo luôn nghĩ cả ở cấp tổng hợp, không chỉ dự án đang mở.
- **Đơn giản trước.** Người dùng cần đủ để theo dõi và dự đoán trễ, không cần chi tiết như phần mềm lập tiến độ chuyên dụng.
- `Package 3.json`, `Package 4.json`, `Casa_Bonita_1.json` chỉ là dữ liệu mẫu, không phải giới hạn của tool.

## Quy tắc làm việc (bắt buộc)

1. **Thay đổi giao diện: đề xuất trước, làm sau.** Người dùng gửi một loạt yêu cầu → Claude trình bày cách làm → chờ duyệt → mới sửa code.
2. **Khi người dùng nói "sửa": gộp toàn bộ yêu cầu vào một lần sửa**, không sửa lẻ.
3. **Không tự merge vào `main`.** Làm trên nhánh riêng, mở PR để người dùng xem bản Preview trên Vercel; chỉ merge khi người dùng ra lệnh.
4. **Ngôn ngữ giao diện:** mọi nút, nhãn, chú thích cố định, thông báo lỗi bằng **tiếng Anh** (máy tính, điện thoại, màn hình kỹ sư).
   Nội dung người dùng nhập (tên công tác song ngữ "English / Tiếng Việt") **giữ nguyên, không dịch, không sửa**.
5. **Chỉ lưu khi bấm Save.** Không auto-save cho bất kỳ vai trò nào.
6. **Điện thoại:** admin chủ yếu xem Schedule và Report → gọn, chữ dễ đọc, ít nút sửa.
7. Không đưa `MONGODB_URI` hay secret vào code phía client; không commit `.env.local`.

## Kỹ thuật

- Stack: Next.js 15 (App Router) + React 19 + TypeScript, Auth.js v5 (next-auth beta, JWT), MongoDB Atlas.
- Deploy: Vercel, tự build từ `main` của `daiduc7297/project-cong-trinh`. Mỗi PR có link Preview.
- Lệnh: `npm run dev` · `npm run build` · `npm run seed` (`-- --reset`, `-- --reset --only=pkg3,pkg4`).

### Cấu trúc

```
src/assets/tien-do.html          ← TOÀN BỘ giao diện (1 file HTML: CSS + JS inline, dòng rất dài)
Tiến_độ_thi_công_V15 (trial ver).html  ← bản gốc tham khảo, KHÔNG sửa
src/app/tien-do/route.ts         ← trả tien-do.html sau khi kiểm tra đăng nhập
src/app/api/projects/...         ← GET/POST danh sách; [id] GET/PUT/DELETE; [id]/lock
src/app/api/users/..., api/me    ← quản lý user (admin), user hiện tại
src/app/login/...                ← đăng nhập email/mật khẩu (đã bỏ PIN và "Quick access" 23/12/2026)
src/app/admin/                   ← /admin: thêm user, đặt mật khẩu, gán quyền
src/lib/access.ts                ← vai trò, quyền ghi, mergeMemberJson (rất quan trọng)
src/lib/session.ts, auth.ts, auth.config.ts, middleware.ts ← xác thực
src/lib/mongo.ts, dns.ts         ← kết nối Atlas (dns.ts vá lỗi querySrv trên Windows)
scripts/seed.ts                  ← nạp JSON mẫu + tạo admin
```

### Sửa `src/assets/tien-do.html`

- Minify một phần, có dòng dài hàng chục nghìn ký tự. Dùng Edit với chuỗi đủ dài để duy nhất; không viết lại cả file.
- 4 tab theo `body[data-tab]`: `1` Schedule (Gantt) · `2` Layout (mặt bằng) · `3` Piling (ép cọc) · `4` Report.
- Đã có: Planned vs Actual, Schedule index (Actual/Planned), Forecast finish, Variance so với baseline, S-curve theo tháng,
  bảng nguồn lực theo tuần (vượt giới hạn tô đỏ), cảnh báo trễ. Mở rộng trên cái có sẵn, không làm lại song song.
- Gọi server qua `api(path, opt)`; lưu qua `flushSave(...)` → `PUT /api/projects/:id` kèm `rev`.
- Còn vài chỗ `claude.use(...)` trong try/catch (di sản bản artifact) — để nguyên.
- Sau khi sửa: `npm run build` và thử trên màn hình hẹp (≤760px).

## Dữ liệu dự án

MongoDB db `tiendo`: `projects` (1 document / dự án), `users`, `members` (projectId + userId + role).
Document `projects`: `{ _id, name, json, rev, lockedBy, lockedByName, lockedAt, updatedAt }`. `json`:

| Khóa | Ý nghĩa | Bước |
|---|---|---|
| `info` | `{name, start, wd (ngày làm/tuần), status (ngày báo cáo), mode: "a" CPM tự động / thủ công}` | — |
| `R` | Công tác: `id, lv (cấp WBS), name, dur, pred ("7FS+0"), res ("NC:12; KS:3"), wt (đầu mục trong W), lot, zn, link, sum, mile` | Kế hoạch |
| | `bs/bf` baseline start/finish · `ins` | Kế hoạch |
| | `pct` (0–1), `as/af` ngày thực tế, `note` | Thực tế |
| `W` | Danh sách đầu mục công việc (song ngữ) — gốc từ BOQ | Kế hoạch |
| `res` | Tài nguyên: `code, name, type, unit, lim (giới hạn), price` | Kế hoạch |
| `mq`, `mrows` | Máy móc theo tuần (`mq[code][ngày đầu tuần]=số lượng`) | Kế hoạch |
| `daily` | `{ngày: {w: tổng công nhân, wx: 0 bình thường / 1 mưa một phần / 2 mưa dừng thi công, n: ghi chú}}` | Thực tế |
| `wk` | Chốt tuần, tự ghi khi bấm Save: `{thứ Hai: {pa, pp, fin, w (TB công nhân/ngày), r1, r2 (ngày mưa)}}` | So sánh |
| `lab` | (cũ) công nhân thực tế theo tuần — fallback khi tuần chưa có `daily` | Thực tế |
| `hideRes` | `true` → ẩn biểu đồ kỹ sư + máy móc dưới Gantt (màn hình và PDF) | — |
| `plan` | Mặt bằng: `W, H, bg, rows[]` — mỗi dãy `{b (lô), n (số căn), z (zone), A/B/C (tọa độ)}` | — |
| `done`, `dd` | Căn đã xong theo đầu mục, ngày xong | Thực tế |
| `done.ho`, `dd.ho` | (24/12/2026) **Bàn giao căn**, dự án thấp tầng có mặt bằng (`isG()`): tab Layout → **Handover**, tick căn đã bàn giao + ngày bàn giao, bảng theo lô (`hoStat`, `hoPanel`). Chỉ để ghi nhận: không phải đầu mục trong `W`/`R`, **không** tính vào % tiến độ, khối lượng, đường S, dự báo, giá trị BOQ. Kỹ sư ghi được (đi cùng `done`/`dd`) | Thực tế |
| `piles`, `pl` | Ép cọc; `pl[] = {n (lô), t (tổng cọc), d (lũy kế)}` | Thực tế |
| `hist` | Các baseline đã lưu | Kế hoạch |
| `R[].v` | (tùy chọn) Giá trị BOQ của công tác. Có `v` → % dự án, đường S tính theo giá trị BOQ thay vì thời lượng. Server đổi `v` thành tỷ trọng với `member`/`xem`; không đặt file có `v` vào `public/` | Kế hoạch |
| `hr` | (tùy chọn) Mặt bằng cao tầng: `floors[]` (ô căn/zone có diện tích + đa giác), `imgs` (ảnh nền, file trong `public/hr/...`), `acts`, `ho` (mốc bàn giao + điều kiện). Công tác có `hf`+`hm` (tầng + ô) hoặc `hl` (danh sách hạng mục); tick lưu ở `done['t'+id]`/`dd` → tab Layout hiện Elevation / Floor plan / 3D / Building-wide, % theo m² | Thực tế |
| `hp` | (tùy chọn) % từng mục trong danh mục `hl`: `{'t'+id: {số thứ tự mục: [%, ngày nhập]}}`, chỉ khi 0 < % < 100; đủ 100% thì chuyển sang `done`/`dd`. `hQ` cộng phần % này vào % công tác. Kỹ sư ghi được (`mergeMemberJson`). Nhập ở tab Layout → **Systems** (23/12/2026): bảng tầng × hệ thống, tự hiện khi dự án có `hr` và có công tác `hl` với mục gắn được vào tầng (tên mục trùng tên/mã tầng = cả tầng; `"B2 – Pump room"` = phòng ở tầng B2; còn lại ở hàng Whole building). Màu theo kế hoạch **tạm tính** từng tầng (`hSysT`: chia đều trong thời gian công tác, không sớm hơn lúc kết cấu tầng đó xong; nhóm kết cấu tìm theo tên hoặc `hr.sk`), không đổi số liệu báo cáo. Công tác `hl` không gắn tầng ở lại **Other items** | Thực tế |
| `hr.cy`, `cyc` | (tùy chọn) Chu trình một tầng kết cấu bằng 3D, tab Layout → **Floor cycle** (23/12/2026, CT2). `hr.cy = {k (nhóm công tác), src (file hình trong public/hr/...: walls, slabs theo px của ảnh `img`), floors[], steps [[loại, tên]] (loại: wr thép vách, wf ván khuôn vách, sf ván khuôn sàn + cây chống, sr thép sàn, pour, strip), pour (bước đổ bê tông, đếm từ 1), prop (số tầng dưới còn giữ cây chống, sửa được trên màn hình)}`. Thực tế: `cyc = {'t'+id: {số thứ tự khu: [ngày xong từng bước]}}`, kỹ sư ghi được (`mergeMemberJson`). Đổ bê tông xong = tick khu xong (`done`/`dd`); các bước trước **không** cộng vào %. Mỗi khu theo dõi riêng, không giả định số đợt đổ. Hình minh họa, không theo bản vẽ thép / ván khuôn. Số tầng chống (2) và thứ tự 6 bước là mặc định, chờ người dùng xác nhận | Kế hoạch, Thực tế |
| `hr.s3`, `hr.eo`, `hr.lv`, `hr.imgs.*.ph` | (tùy chọn, 31/12/2026, SEMV2) Kết cấu ngầm / bể: `s3` = file hình 3D trong `public/hr/...` → tab Layout → **3D** dùng bộ xem WebGL (`x3…`, three.js ở `public/m4d/lib/`): Actual / Plan at date (kéo ngày, Play) / Status by activity, cắt E–W, N–S, Spread levels, bật tắt lớp, chạm cấu kiện xem ngày. File: mm, `layers[]` (`f` tầng trong `hr.floors`, `st` [[mã công tác, giai đoạn x đào / l lót / r thép / f ván khuôn / c bê tông]]), `parts[]` (`l` lớp, `f`+`i` tầng + ô (số thứ tự hoặc mã ô), `g` hình: `p` khối đùn, `t` ống, `i` cọc, `w` tường một mặt). `eo` = thứ tự tầng trên Elevation (trên xuống), `lv` = `{tầng: [cao độ đáy, đỉnh] m}`, ô có `l` = vị trí nhãn. `imgs.<khóa>.ph` + `phw` = ảnh công trường và khung của nó → nút **Site photo** (mặc định tắt). Không có các khóa này thì giữ cách hiển thị cũ | Kế hoạch |
| `m4d` | (tùy chọn) Mô hình 4D trên tab Layout: `{src: "/m4d/<file>.json", lots: {lô: biến thể mô hình}, lotInfo}`. Công tác có `lot` + `m4 = [[khóa cấu kiện, "b" tiến triển / "r" tháo-cắt], …]`. File mô hình trong `public/m4d/` (thư viện three.js r128 tự host ở `public/m4d/lib/`). Loại cấu kiện: `fixed`, `build` (chưa làm thì ẩn), `demo` (có sẵn → phá thì mất), `exc` (đất: co dần theo % rồi mất), `temp` (lắp rồi tháo), `grout` (đất đổi màu). Có `m4d` thì tab Layout hiện 4D thay cho mặt bằng; nút ⌖ ở Schedule nhảy sang 4D đúng lô + cấu kiện. **Thực tế của dự án 4D nhập ở tab Layout** (30/11/2026): sơ đồ tuyến các hố (vị trí theo Km trong `lotInfo`, vd. "Km21+810 · Tunnel 1"), bảng tiến độ chi tiết của hố đang chọn (Gantt nhỏ, % kế hoạch, ô nhập thực tế, trạng thái thực tế so với kế hoạch, cấu kiện; các dòng sau cổng nghiệm thu phụt vữa bị khóa tới khi cổng đạt 100%), bảng hố × đầu mục. Trường tùy chọn của công tác: `by` (đơn vị thực hiện), `qt` khối lượng kế hoạch, `qu` đơn vị, `qd` khối lượng thực tế → `pct = qd/qt`; không có `qt` thì nhập %. Chỉ admin/`sua` nhập (kỹ sư chưa mở). Bảng chi tiết hố (1/12/2026): cột Gantt thay bằng thanh "Progress vs plan" (`m4Bar`: thực tế + vạch kế hoạch tại ngày báo cáo) và cột Actual rate / Plan rate theo ngày (`m4Rates`); sơ đồ tuyến hố thu gọn (1 dòng/hầm). Report: bảng **A2. QUANTITIES BY PIT** (`m4LotTable`, gọi qua `lotTable` khi có `m4d`) — từng hố × đầu mục: Done/total, Actual, Planned, Behind now, Actual/Planned rate; có trên điện thoại và PDF. Tab Schedule của dự án 4D chỉ xem; nút "✎ Edit plan" mở lại lưới để sửa kế hoạch | Thực tế |
| `m4d` (mô hình `hd`) | (31/12/2026) File mô hình có `hd:1` → có vật liệu, cạnh, bóng đổ, nút cắt E–W / N–S; `meta.<cấu kiện>.lf` = số đợt đổ (đợt của từng khối ở vị trí 7), `op` độ trong, `views` góc nhìn, khối `["r",cx,cy,vật liệu,[r,z…]]` = khối tròn xoay. `m4` có thêm phần tử thứ 3 = giai đoạn `r` thép / `f` ván khuôn / `c` bê tông / `s` chống | Kế hoạch |
| `boq` | (tùy chọn) Giá trị theo BOQ hợp đồng: `{name, W, ut {mã căn: loại căn}, bills [{c, n, lot, units, ty, L:[{c, d, u, q, p, t (KL theo loại căn), w ([[đầu mục, tỷ lệ tầng]] / "P" cọc / null chưa gắn), g}]}], other [{c, n, a, m: "time"/"none"}], G}`. Nạp bằng menu ⋯ → Import BOQ (file JSON do Claude dựng từ BOQ Excel, KHÔNG commit vào repo vì có đơn giá). Tick căn → giá trị = KL loại căn × đơn giá. Tab **BOQ** (`V.tab=6`, giữa Recovery và Report, chỉ admin/`sua` và dự án có `boq`): ô tóm tắt, bảng theo nhóm, theo Bill/lô (bấm để xổ từng dòng BOQ), theo đầu mục, Export BOQ progress (.xlsx), Import BOQ; điện thoại dạng thẻ. Report chỉ giữ tóm tắt + bảng theo nhóm, có nút Hide/Show (lưu theo trình duyệt, `tdBoqRep`) và ô chọn "Include value by BOQ" khi xuất PDF. Đầu mục trong `boq.W` khớp với `S.W` **theo tên** (đúng tên, rồi phần tiếng Anh; `wren {tên cũ: tên mới}` để đổi tên khi Import – có hỏi). `other[].h {ngày: tỷ lệ}` = % tự nhập theo ngày báo cáo (Preliminaries, ngoài nhà); mọi khoản `other` không theo lịch cố định → kế hoạch chia đều từ khởi công đến ngày bàn giao (22/12/2026). **Kế hoạch luôn đủ 100% giá trị hợp đồng khi đến hạn**: dòng BOQ chưa gắn công tác, công tác thiếu baseline cũng chia đều theo thời gian; phần chưa gắn cộng ở `tot.nl`, ghi rõ là chưa đo được phần đã làm. Khoản trả theo lịch cố định, tự tính, không nhập tay (kế hoạch = thực tế), tính từ `info.start` (30/11/2026, Estiva Bill 1a/1b/1c): `m:"start"` = 100% từ ngày khởi công; `m:"month", mo` = mỗi tháng thi công 1/mo, tháng tính từ ngày đầu tháng đó; `m:"endm", mo` = 100% từ ngày đầu tháng thi công thứ mo (`n` là tên khoản, không dùng cho số tháng). Dòng BOQ trễ khi thực tế thua kế hoạch >5% giá trị dòng (đỏ, "N lines late"). Server bỏ đơn giá với `member`/`xem` (`stripBoqMoney`) | Thực tế |
| `rq` | (tùy chọn) Nguồn lực kế hoạch nhập theo kỳ thay cho theo công tác: `{mã tài nguyên: {ngày đầu kỳ: số lượng}}`, giữ nguyên tới kỳ sau; có `rq[mã]` thì thay tổng `res` của mã đó (`usage()`). Dùng khi site gửi biểu đồ nhân lực theo tháng | Kế hoạch |
| `info.alt` | `true` = dự án thử / phương án khác của một dự án đang chạy: server updates **không** tìm theo tên trúng dự án này (chỉ theo `projectId`), để số công nhân hằng ngày không bị ghi nhầm. Khi dùng chính thức thì bỏ cờ này | — |
| `hol`, `hols`, `hide`, `pj` | Ngày nghỉ, cột ẩn, cấu hình phụ | — |

**Ngày lưu dạng số ngày kể từ 1970-01-01** (vd. `20727` = 2026-10-01). Không đổi sang chuỗi.

## Vai trò & quyền (`src/lib/access.ts`)

| Role | Quyền |
|---|---|
| `xem` | Chỉ đọc, xuất PDF/JSON |
| `member` | Kỹ sư hiện trường; server chỉ ghi `done`, `dd`, `piles`, `pl[].d` qua `mergeMemberJson` — không đụng kế hoạch |
| `sua` | Lưu dự án được gán; không xóa |
| `admin` | Xóa dự án; admin hệ thống vào `/admin` |

- Thêm số liệu thực tế mà kỹ sư cần nhập (vd. nhân công, máy móc thực tế) → **phải thêm vào `mergeMemberJson`**, nếu không server bỏ qua.
- Ghi đồng thời: `findOneAndUpdate` theo `rev`; sai rev → 409, client nhận bản mới nhất. Lock mềm 60 giây (`LOCK_MS`).

## Thêm dự án mới

Người dùng gửi **BOQ hợp đồng, mặt bằng, mốc khởi công / hạn hợp đồng, giới hạn nguồn lực**.
1. Từ BOQ gom thành đầu mục `W` (đủ để theo dõi, không quá chi tiết) và gán trọng số.
2. Lập `R` theo lô/zone, thời gian, quan hệ, nguồn lực; kiểm tra không vượt giới hạn `res.lim`.
3. Dựng `plan.rows` từ mặt bằng. Chốt baseline.
4. Nhập qua "Import JSON (as new project)", hoặc server update có `create: {id, name, json}` (chỉ thêm mới, không ghi đè dự án có sẵn; vd. `2026-12-22-b4-site-project`). Chỉ thêm vào `scripts/seed.ts` khi người dùng yêu cầu.
5. Kiểm tra dự án mới hiển thị đúng ở cả 4 tab và không ảnh hưởng dự án khác.

### Server update có xem trước

Update trong `src/updates/` có `previewOverlay: true` **không ghi** khi chạy trên Vercel Preview: Preview chỉ hiện kết quả tạm (và tắt Save của dự án đó, trả 403), dữ liệu thật đổi khi merge lên `main`. Thao tác đổi hình `hr`: `hrFloor` (thay ô của tầng, `from` = vị trí ô cũ → giữ số đã tick), `hrAddFloors`, `hrActs`, `hrFloorSet`, `tasksIf`, `plTotal`, `renameTasks`.

## Đã quyết định KHÔNG làm (đừng đề xuất lại)

Màn hình tổng quan nhiều dự án (xem từng dự án trên điện thoại là đủ) · máy móc thực tế · kỹ sư thực tế ·
báo cáo tuần riêng (tab Report đã đủ) · gán thầu phụ/tổ đội · nhật ký thay đổi · ảnh hiện trường ·
tách tiến độ hợp đồng riêng (BL1 = tiến độ chốt với CĐT, coi là tiến độ hợp đồng).

## Dự báo theo năng suất (đã có)

- `paceFC(c)` trong tien-do.html: mỗi công tác có ngày xong dự báo = ngày báo cáo + phần còn lại ÷ tốc độ thực tế.
  Tốc độ thực tế = khối lượng đã xong ÷ số ngày làm việc **từ ngày bắt đầu kế hoạch** (hoặc ngày bắt đầu thực tế nếu sớm hơn), hoặc 4 tuần gần nhất; <10% → tốc độ kế hoạch; chưa bắt đầu mà quá ngày → thời lượng kế hoạch tính từ ngày báo cáo.
  Công tác đã xong lấy **ngày tick căn cuối cùng** làm ngày xong thực tế (`fcLast`). Trễ lan sang công việc sau theo liên kết (dùng hết dự trữ trước). Công tác kéo dài cả dự án (ban chỉ huy) không dự báo.
- **Xếp hàng theo năng lực** (chỉ đầu mục theo dãy/lô, `fcKey` = `w`+wt; cao tầng không áp dụng): đầu mục đang **chậm so với kế hoạch** thì không được làm nhanh hơn tốc độ thực tế của cả đầu mục —
  các dãy còn lại xếp hàng theo thứ tự ngày bắt đầu kế hoạch, mỗi dãy mất (khối lượng còn lại ÷ tốc độ). Chưa đủ số liệu (<10% hoặc <10 ngày) → xếp hàng theo tốc độ kế hoạch.
  Không dùng giả định "mọi dãy trễ cùng khởi công hôm nay song song".
- **Behind now** (`fcBehind`): ngày báo cáo − ngày mà kế hoạch đạt khối lượng thực tế hiện tại (ngày làm việc). Có ở bảng đầu mục, bảng dãy, ô "Behind plan now" và điện thoại.
- Basis của đầu mục lấy từ công tác quyết định ngày xong (`fcBasis`): "LOT · queued behind N lots…", "delayed by predecessor: <công tác gốc>" (lần ngược liên kết tới công tác gốc gây trễ).
- Số ngày trễ là **số thật**, không nhân hệ số (người dùng đã bỏ hệ số +20%).
- Bảng đầu mục (work item): cột **Δ = ngày xong dự báo − ngày xong baseline** của cả đầu mục.
- Bảng dãy/khu vực (lot/area, theo summary cha của công tác): **Max delay = số ngày trễ của công tác trễ nhất** trong dãy — để dãy làm sớm không che dãy đang trễ.
- Bảng A2 (khối lượng theo lô): dãy có công tác nào **thực tế lũy kế < kế hoạch đến ngày báo cáo** → tiêu đề dãy đỏ, ghi "N late", dòng công tác trễ đỏ.
- Mốc cuối (nghiệm thu, bàn giao, milestone) phải **có liên kết** tới công tác cuối của từng dãy (vd. lắp mái canopy), nếu không trễ của dãy không lan tới "Forecast delay" toàn dự án. Milestone không lan trễ → liên kết thẳng từ công tác, không qua milestone.
- **Tab Report trên điện thoại** (24/11/2026, thay bản 19/11): màn hình chính chỉ gồm 1 Overall status (Actual / Plan to date / Delay, Baseline → Forecast, Behind plan now, nút Rate) · 2 Quantities by lot (thấp tầng) / by floor (cao tầng) lấy từ bảng A2 bản máy tính, vuốt ngang, cột Work item đứng yên, chạm dòng lô/tầng để xổ ra · 3 Manpower. Nút Expand = báo cáo đầy đủ như máy tính.
- Report bảng **A (khối lượng lũy kế)** mọi dự án có thêm cột **Behind now / Actual rate / Planned rate** (cùng cách tính bảng forecast theo đầu mục, `fcGrp` / `fcMetCells`). Dự án cao tầng: **không có bảng FORECAST BY LOT / AREA**; bảng A, A2 (theo tầng), A3 nằm ngay sau bảng forecast theo đầu mục, trước Line of balance (19/11/2026). Bảng A2 theo lô (thấp tầng) và A2 theo tầng (cao tầng) cũng có 3 cột này; dòng tiêu đề lô/tầng ghi Behind now của cả lô/tầng.
- Thanh công cụ tab Schedule (Add row … View) mặc định ẩn; nút **🛠 Tools** ngay sau nút Auto (ngày báo cáo) bật/tắt; tab Report không còn thanh Scale/Baseline/View, nhớ theo trình duyệt (`tdTools`), ghi "· BLn" khi đang xem baseline cũ; nhãn lọc "Showing: …" vẫn hiện khi thanh ẩn (30/11/2026). Tab BOQ cuộn bằng khung toàn chiều rộng (`.pl.bqo`), nội dung giữa tối đa 1320px.
- Tab Schedule (máy tính): dòng tháng/tuần của Gantt ghim khi cuộn (`gantt(c,false,1)` → `.gth` sticky), tiêu đề bảng trái ghim; không còn thanh kéo ngang trên đầu (`.sbt` ẩn), thanh cuộn ngang ở mép dưới mỗi bên, bảng trái không có thanh cuộn dọc (`#lp` overflow-y:hidden, lăn chuột chuyển sang Gantt qua `onwheel`); khung tiêu đề Gantt `.gwr` rộng theo SVG (max-content) để dòng ngày không bị cụt khi cuộn ngang (1/12/2026).
- Thẻ công tác trên điện thoại (Schedule): `Forecast` luôn một dòng riêng, `Layout ›` ở góc dưới bên phải.
- Hiển thị: chip `Forecast` trên Schedule, mục FORECAST trong Report (+PDF) gồm bảng theo đầu mục và bảng **FORECAST BY LOT / AREA**, ô "Lots / areas forecast late"; trên điện thoại có thẻ "Lots late" và danh sách "By lot / area"; dự án cao tầng có thêm biểu đồ Line of balance.

## Báo cáo rút gọn PDF (22/12/2026)

- Export ▾ → **Export summary report (PDF)**: báo cáo ngắn cho hiện trường, A4 ngang, song ngữ, theo mẫu của người dùng. Hàm `makeSum(o)` và nhóm `su…` trong tien-do.html, dùng chung mọi dự án. Báo cáo đầy đủ (`makePdf`) giữ nguyên.
- Trang 1: 4 ô số liệu, đường S, công nhân 4 tuần đủ gần nhất, công tác chính. Trang 2: tình trạng lô, câu bù tiến độ, 5 việc chậm nhất, việc cần xong trong 2 tuần. Trang 3 (nếu có BOQ, được xem giá và bật ô chọn): giá trị theo BOQ. Các trang sau: mặt bằng từng công tác (4 hình/trang).
- **Trang riêng theo loại dự án** (22/12/2026, chọn theo dữ liệu, không theo tên): **cao tầng** (`suTower`: `hr` có tầng `k:'apt'`) → mặt cắt tòa nhà + 3D + mốc chính (`suSection`, `h3dImg`, `suMiles`), biểu đồ các công tác lên tầng (`suLob`), tiến độ tổng (`suMaster`), mặt bằng tầng đang làm hoặc chậm (`suFloors`, tối đa 16, chậm nhất trước). **4D** (`m4d`) → ảnh 3D từng hố/bể (`suPits`, có sơ đồ tuyến khi `lotInfo` có Km), tiến độ tổng, mốc chính. Có `hr` không phải tòa nhà → mặt bằng khu vực đang làm. Bảng tầng × công tác chỉ in khi có từ 3 công tác và đủ dày.
- `suModel` gom số liệu, cùng cách tính với tab Report (`rptData`, `fcBehind`, `paceFC`, `rcSolve`, `boqCalc`). % từng lô ở báo cáo này **không tính ép cọc** (bảng A2 có tính). Công tác liền nhau có số liệu giống hệt ở mọi lô được gộp một dòng (`suMerge`).
- Ép cọc các lô gộp một dòng "Ép cọc x/y cọc" (`o.pile`). Việc ngoài mặt bằng (cọc thử, ngoài nhà…): còn 1–2 việc thì ghi tên việc, nhiều hơn thì ghi tên nhóm + "Chưa xong: …". Công tác nhập tay còn 0% mà việc nối FS sau nó đã xong (`suStale`) → không tính là chậm, ghi "Not updated / Chưa cập nhật số liệu" kèm số dòng.
- `info.cf` (tùy chọn): ngày hoàn thành theo hợp đồng, nhập ở Project settings → Contract finish; chỉ để hiện trên báo cáo này.
- Chưa có: sản lượng CĐT xác nhận, tiền đã nhận, đợt thanh toán (mẫu của người dùng có, tool chưa có dữ liệu; chờ quyết định).

## Việc có thể cân nhắc sau

- Nhắc việc (quên nhập công nhân trong ngày, cảnh báo trễ).
