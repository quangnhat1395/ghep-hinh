# Ghép Hình

Game ghép hình cho Android: chọn ảnh (tải từ máy hoặc kho ảnh mẫu), ảnh bị chia N×N mảnh.
Mỗi lượt hiện 1 mảnh — chạm để xoay 90°, kéo lên bảng để đặt, bấm "Đổi mảnh" để lấy mảnh ngẫu nhiên khác.

## Chạy thử trên trình duyệt
```
npm install
npm run dev
```
Mở trên điện thoại (cùng Wi-Fi): dùng địa chỉ `Network:` mà Vite in ra.

## Build APK
Cần cài **Android Studio** (đã kèm JDK và Android SDK).
```
npm run android          # build web + đồng bộ vào thư mục android/
cd android
.\gradlew assembleDebug
```
APK: `android/app/build/outputs/apk/debug/app-debug.apk` — chép sang điện thoại để cài.
Hoặc `npx cap open android` rồi bấm Run trong Android Studio.

## Build APK tự động trên GitHub (không cần Android Studio)
Mỗi lần đẩy code lên nhánh `main`, GitHub Actions tự build (file `.github/workflows/build-apk.yml`)
và tạo một **Release** chứa `ghep-hinh.apk`. Link tải bản mới nhất (chia sẻ cho bạn bè được nếu repo để Public):
```
https://github.com/<tên-tài-khoản>/<tên-repo>/releases/latest/download/ghep-hinh.apk
```
Muốn build lại mà không sửa code: tab **Actions** → **Build APK** → **Run workflow**.

## Bảng xếp hạng online (Firebase, miễn phí)
Chưa cài thì bảng xếp hạng chỉ lưu điểm trên từng máy. Để mọi người chơi so điểm với nhau:

1. Vào https://console.firebase.google.com → **Add project** (Tạo dự án), đặt tên, có thể tắt Google Analytics.
2. Menu trái **Build → Firestore Database → Create database** → chọn vị trí (ví dụ `asia-southeast1`) → **Start in production mode**.
3. Tab **Rules** của Firestore: xoá hết, dán toàn bộ nội dung file `firestore.rules` → **Publish**.
4. Bánh răng ⚙ cạnh *Project Overview* → **Project settings**:
   - **Project ID** → điền vào `projectId` trong `src/leaderboard-config.js`.
   - Mục *Your apps* → bấm biểu tượng **Web `</>`** → đặt tên → **Register app**; trong đoạn code hiện ra, lấy giá trị `apiKey` → điền vào `apiKey`.
5. Chạy lại `npm run android` (hoặc `npm run dev` để thử trên trình duyệt).

Điểm = số mảnh × 100 (×1,5 nếu bật xoay) × hệ số thời gian: ghép xong trong 6 giây/mảnh (9 giây/mảnh nếu có xoay) được đúng điểm gốc, nhanh hơn tối đa ×2, chậm hơn giảm dần.
