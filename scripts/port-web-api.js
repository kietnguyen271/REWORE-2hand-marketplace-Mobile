// Sinh src/api/rewore.ts từ client/app/lib/api.ts (bản web) để mobile dùng chung đúng API và kiểu dữ liệu.
// Chạy lại mỗi khi web đổi API: node scripts/port-web-api.js
const fs = require("fs");
const path = require("path");

const webFile = path.resolve(__dirname, "../../client/app/lib/api.ts");
const outFile = path.resolve(__dirname, "../src/api/rewore.ts");
let s = fs.readFileSync(webFile, "utf8").replace(/\r\n/g, "\n");

const rep = (a, b) => {
  if (!s.includes(a)) throw new Error("Không tìm thấy đoạn cần thay: " + a.slice(0, 80));
  s = s.split(a).join(b);
};

// Địa chỉ API của Expo
rep(
  `export const API_BASE_URL =
  process.env.NEXT_PUBLIC_REWORE_API_URL ??
  process.env.NEXT_PUBLIC_API_URL ??
  "http://localhost:3001";`,
  `import { getAuthToken } from "./client";

export const API_BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3001";

/** Ảnh chọn từ máy (expo-image-picker) để gửi qua FormData của React Native. */
export type UploadFile = { uri: string; name: string; type: string };
const isFileLike = (value: unknown): value is UploadFile =>
  typeof value === "object" && value !== null && "uri" in value;`
);

// Token: mobile giữ token trong bộ nhớ (authStore nạp từ SecureStore), không dùng localStorage.
const tokenStart = s.indexOf("export function getStoredToken() {");
const tokenEnd = s.indexOf("function toQueryString(");
if (tokenStart < 0 || tokenEnd < 0) throw new Error("Không tìm thấy khối lưu token");
s =
  s.slice(0, tokenStart) +
  `export function getStoredToken() {
  return getAuthToken();
}

let pendingOtpEmail = "";
export function setPendingOtpEmail(email: string) {
  pendingOtpEmail = email;
}
export function getPendingOtpEmail() {
  return pendingOtpEmail;
}
export function clearPendingOtpEmail() {
  pendingOtpEmail = "";
}

` +
  s.slice(tokenEnd);

// File của trình duyệt -> ảnh của React Native
rep("  images?: Array<string | File>;", "  images?: Array<string | UploadFile>;");
rep(
  '    typeof File !== "undefined" ? images.filter((image): image is File => image instanceof File) : [];',
  "    images.filter(isFileLike);"
);
rep('    } else if (typeof File !== "undefined" && image instanceof File) {', "    } else if (isFileLike(image)) {");
rep("  uploadAvatar: (file: File) => {", "  uploadAvatar: (file: UploadFile) => {");
rep("  uploadPaymentProof: (id: string, file: File) => {", "  uploadPaymentProof: (id: string, file: UploadFile) => {");
// FormData của RN nhận object {uri,name,type}
s = s.replace(/formData\.append\(("[A-Za-z]+"), (file|image)\)/g, "formData.append($1, $2 as unknown as Blob)");

const header = `/* eslint-disable */
// TỆP SINH TỰ ĐỘNG từ client/app/lib/api.ts bằng scripts/port-web-api.js — đừng sửa tay, sửa bên web rồi chạy lại script.
`;
fs.writeFileSync(outFile, header + s);
console.log("Đã sinh", path.relative(process.cwd(), outFile));
