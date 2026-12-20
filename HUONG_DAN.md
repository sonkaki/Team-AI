# Đội AI – group chat miễn phí: hướng dẫn cho người mới

Trang web gồm một **Trưởng nhóm** (Gemini) điều phối 5 thành viên AI miễn phí (Groq, OpenRouter, Gemini Flash‑Lite). Mọi trao đổi hiện trong một khung chat chung, cuối cùng có tin **KẾT QUẢ**.

- Không cần máy chủ, không tốn tiền: trang chạy hoàn toàn trong trình duyệt.
- Key chỉ lưu trên trình duyệt của từng máy, chỉ gửi thẳng tới Google / Groq / OpenRouter.

---

## Bước 1. Lấy key miễn phí (làm trên máy tính cho dễ)

| Nhà cung cấp | Vai trò trong đội | Cách lấy | Bắt buộc? |
|---|---|---|---|
| Gemini (Google AI Studio) | Trưởng nhóm | Vào https://aistudio.google.com/apikey → đăng nhập Gmail → **Create API key** → chép key (dạng `AIza…`) | Nên có |
| Groq | Thành viên chính | Vào https://console.groq.com/keys → đăng nhập → **Create API Key** → chép key (dạng `gsk_…`) | Nên có |
| OpenRouter | Thành viên dự phòng | Vào https://openrouter.ai/settings/keys → đăng nhập → **Create Key** → chép key (dạng `sk-or-…`) | Không bắt buộc |

Lưu ý:
- Không cần thẻ tín dụng. Nếu trang nào đòi nạp tiền thì bỏ qua, chỉ dùng mô hình miễn phí.
- Key giống mật khẩu: **không gửi qua chat, email, Zalo**. Lộ key thì vào lại trang trên, xoá key cũ, tạo key mới.

## Bước 2. Đưa trang lên mạng miễn phí (GitHub Pages)

Làm một lần trên máy tính Windows (Chrome hoặc Edge):

1. Tải tệp `doi-ai-group-chat-v4.zip` về, bấm chuột phải → **Extract All** (giải nén).
2. Vào https://github.com → **Sign up** tạo tài khoản miễn phí (nếu chưa có).
3. Bấm dấu **+** góc trên bên phải → **New repository**.
   - Repository name: `doi-ai`
   - Chọn **Public**
   - Bấm **Create repository**.
4. Ở trang vừa tạo, bấm dòng chữ **uploading an existing file**.
5. Mở thư mục đã giải nén, chọn **tất cả các tệp** bên trong (19 tệp, không có thư mục con), kéo thả vào trang GitHub → đợi tải xong → bấm **Commit changes**.
   - Kiểm tra: ngay trang đầu repository phải thấy `index.html`, `marked.min.js`, `purify.min.js`.
6. Bấm **Settings** → mục **Pages** (cột trái) → phần *Build and deployment*:
   - Source: **Deploy from a branch**
   - Branch: **main**, thư mục **/(root)** → **Save**.
7. Đợi 1–2 phút, tải lại trang Settings → Pages, sẽ thấy địa chỉ dạng
   `https://<tên-tài-khoản>.github.io/doi-ai/`. Đó là trang của Đội AI.

Mã nguồn công khai trên GitHub nhưng **không chứa key**, nên không sao.

Cập nhật bản mới sau này: vào repository → **Add file** → **Upload files** → kéo các tệp mới vào (trùng tên sẽ tự thay) → **Commit changes**. Đợi 1–2 phút rồi mở trang và bấm **Ctrl+F5** (điện thoại: tải lại trang).

## Bước 3. Mở trên Windows và điện thoại

- **Windows**: mở địa chỉ trên bằng Chrome/Edge. Muốn có biểu tượng như phần mềm: bấm biểu tượng **Cài đặt** (hình màn hình có mũi tên) ở thanh địa chỉ.
- **Điện thoại Android**: mở địa chỉ bằng Chrome → nút ⋮ → **Thêm vào màn hình chính** / **Cài đặt ứng dụng**.
- **iPhone**: mở bằng Safari → nút Chia sẻ → **Thêm vào MH chính**.
- Mỗi máy lưu key và lịch sử riêng, nên **nhập key trên từng máy**.

## Bước 4. Dùng lần đầu

1. Bấm ⚙ → thẻ **Key** → dán key → bấm **Kiểm tra key và tự xếp đội**.
   - Dòng nào ghi "dùng được" là được. Trang tự chọn mô hình cho trưởng nhóm và từng thành viên.
   - Nếu Groq báo "Không kết nối được": có thể Groq chặn gọi từ trình duyệt; khi đó dùng OpenRouter và Gemini thay, đội vẫn chạy.
2. Thẻ **Đội**: xem / sửa tên, vai trò, mô hình; tắt người không cần.
3. Gõ việc ở ô dưới cùng → **Gửi** (máy tính: Ctrl+Enter).
4. Dưới tin **KẾT QUẢ** có **Chép** và **Tải .md** để đưa vào Word.

Chưa có key mà muốn xem thử: ⚙ → **Tuỳ chọn** → bật **Chạy thử**.

### Gửi kèm tệp, thư mục

Trang web không tự mở được thư mục trên máy (ví dụ "thư mục 900m3 ngoài Desktop"). Mem chọn tệp để gửi kèm:

- **📎**: chọn một hoặc nhiều tệp. **📁** (chỉ trên máy tính): chọn cả thư mục.
- Nên dùng **Chrome** hoặc **Edge** để đính kèm. Cốc Cốc có thể chặn hộp chọn tệp.
- Đọc được: `.txt .csv .md .json`, Excel `.xlsx` (lấy giá trị đã tính, không lấy công thức), Word `.docx`.
- `.pdf` và ảnh `.jpg .png`: Gemini đọc giúp (cần key Gemini, mỗi tệp tốn 1 lượt, tối đa 15 MB).
- Không đọc được: `.doc .xls` (lưu lại thành `.docx .xlsx`), bản vẽ `.dwg .dxf` (xuất PDF trước).
- Tối đa 30 tệp, tổng khoảng 300.000 ký tự. Trưởng nhóm đọc gần hết; thành viên chỉ đọc đoạn đầu, trưởng nhóm sẽ chép số liệu cần thiết vào việc giao.
- Không đính kèm hồ sơ mật của khách hàng (xem mục rủi ro).

Việc gửi đi mà đội chưa trả lời (do lỗi, mất mạng…) sẽ có nút **Gửi lại cho đội** ngay bên dưới.

### Đội mặc định

| Thành viên | Thế mạnh |
|---|---|
| Trưởng nhóm | Hiểu yêu cầu, chia việc, xem xét, tổng hợp kết quả cuối |
| Kỹ sư công nghệ | Tính toán công nghệ, thủy lực, kích thước bể, thiết bị |
| Chuyên viên tiêu chuẩn | QCVN, TCVN, luật, nghị định, thông tư |
| Kỹ sư dự toán | Bóc khối lượng, dự toán sơ bộ |
| Chuyên viên soạn thảo | Thuyết minh, báo cáo, công văn |
| Kỹ sư phản biện | Kiểm tra chéo sai số, đơn vị, quy chuẩn |

### Hai chế độ

- **Kỹ lưỡng**: chia việc → làm → trưởng nhóm xem xét, giao sửa (tối đa số vòng trong Tuỳ chọn) → kết quả. Tốn khoảng 3–5 lượt Gemini mỗi việc.
- **Nhanh**: chia việc → làm → kết quả. Khoảng 2 lượt Gemini mỗi việc.

## Giới hạn và rủi ro cần biết

- **Lượt miễn phí có hạn**: Gemini chỉ cho một số lượt mỗi ngày, tuỳ mô hình (có mô hình chỉ khoảng 20 lượt/ngày). Groq khoảng 1.000 lượt/ngày. OpenRouter miễn phí khoảng 50 lượt/ngày. Hết lượt thì đội tự đợi hoặc chuyển mô hình dự phòng, và ghi chú trong chat.
- **Dữ liệu**: gói miễn phí có thể được nhà cung cấp dùng để cải thiện sản phẩm (Google ghi rõ điều này ngoài EU). **Không đưa số liệu mật, hồ sơ khách hàng** vào.
- **Các AI không có internet**: số hiệu văn bản, giới hạn quy chuẩn, đơn giá phải kiểm tra lại. Kết quả luôn có mục "Cần kiểm tra lại".
- **Key lưu trong trình duyệt**: ai dùng chung máy / tài khoản trình duyệt, hoặc tiện ích trình duyệt lạ, có thể đọc được key. Trên máy lạ, bỏ chọn **Ghi nhớ key** (key tự xoá khi đóng tab) hoặc bấm **Xoá key** khi dùng xong.
- **Trang báo lỗi** (dải đỏ trên cùng hoặc tin "Lỗi: …" trong chat): chụp màn hình gửi lại. Nếu không thấy gì: bấm **F12** → thẻ **Console** → chụp các dòng đỏ.
- **Lịch sử chat** lưu trong trình duyệt. Xoá dữ liệu trình duyệt là mất; tải `.md` những kết quả quan trọng.

## Cấu trúc tệp

| Tệp | Nội dung |
|---|---|
| `index.html`, `style.css` | Giao diện |
| `app.js` | Group chat, cách trưởng nhóm điều phối |
| `team.js` | Đội mặc định, cách tự chọn mô hình |
| `providers.js` | Gọi Gemini, Groq, OpenRouter |
| `sw.js`, `manifest.webmanifest`, `icon*.png`, `icon.svg` | Cài lên màn hình điện thoại |
| `marked.min.js`, `purify.min.js` | Thư viện marked (MIT) và DOMPurify (Apache‑2.0/MPL‑2.0) để hiển thị bảng, định dạng an toàn |
| `read-excel-file.min.js`, `mammoth.browser.min.js` | Thư viện đọc Excel (MIT) và Word (BSD‑2) |
