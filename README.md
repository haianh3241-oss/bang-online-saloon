# BANG! Online — Base Game + Dodge City (3–8 Người Chơi)

Phiên bản web multiplayer thời gian thực của trò chơi thẻ bài **BANG!** (bao gồm trọn vẹn **Base Game + Dodge City**: **120 lá bài duy nhất**, **31 nhân vật**, **luật 3–8 người**), tối ưu cho điện thoại (Mobile-First PWA) và tích hợp sẵn **Voice Chat WebRTC**.

## Tính Năng Nổi Bật

- **100% Luật Base Game + Dodge City:**
  - Đầy đủ 80 lá Base Game + 40 lá Dodge City (bao gồm 14 thẻ Xanh lá trì hoãn 1 lượt, 5 thẻ trả thêm chi phí) với cam kết bảo toàn bộ bài `assertDeckInvariant` **không bao giờ trùng bài**.
  - Đầy đủ 31 nhân vật; đầu ván chia riêng **3 nhân vật không trùng nhau** để mỗi người chọn 1.
  - Hỗ trợ đầy đủ 4–7 người chuẩn, luật săn đuổi tam giác **3 người**, và **8 người (2 Renegade độc lập)**.
- **Phòng chờ ngồi trực tiếp tại bàn (8 ghế):** Bấm link mời là ngồi ngay vào bàn Saloon, đổi chỗ ngồi, thêm **Bot AI chiến thuật**, bật Mic trò chuyện ngay trong lúc chờ.
- **Voice Chat WebRTC P2P:** Tích hợp sẵn ngay trên web (có khử vọng/lọc ồn và vòng sáng avatar khi nói).
- **Mobile-First:** Thao tác chạm 2 bước chống bấm nhầm, trợ lý tính khoảng cách & tầm súng trực quan, Bottom Sheet xem bài đối thủ, giữ sáng màn hình (Wake Lock).

## Chạy Thử Trên Máy Cá Nhân

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy test luật & giả lập 1.000 ván Bot
npm test
npm run sim

# 3. Chạy dev server (cổng 3001) + Vite frontend (cổng 5173)
npm run dev:server
npm run dev:web
```

## Deploy Lên Render (Miễn Phí / Cụm Singapore)

Dự án đã cấu hình sẵn `render.yaml` dạng **Single Web Service** (chạy chung Frontend + Backend + Socket.IO trên cùng 1 cổng):

1. Đẩy thư mục dự án lên GitHub.
2. Vào [Render Dashboard](https://dashboard.render.com) → **New +** → **Blueprint** (hoặc **Web Service**), chọn repo GitHub này.
3. Render tự đọc `render.yaml`:
   - Region: `singapore`
   - Build Command: `npm install && npm run build`
   - Start Command: `npm start`
   - Health Check: `/api/health`
4. *(Tùy chọn cho Voice Chat qua mạng 4G/5G)*: Đăng ký tài khoản miễn phí tại Metered Open Relay và điền 3 biến môi trường `TURN_URL`, `TURN_USERNAME`, `TURN_CREDENTIAL` trong tab **Environment** trên Render.
