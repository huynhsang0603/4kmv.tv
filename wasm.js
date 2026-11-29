const axios = require("axios");
const vm = require("vm");
const { BASE_URL, HEADERS } = require("./utils");

let cachedWasmFactory = null;
let cachedWasmUrl = "";

/**
 * Lấy URL phát trực tiếp (signed play URL) cho một video từ 4KVM.
 *
 * @param {string} jsPath - Đường dẫn đến tệp JavaScript chứa mã xử lý Wasm.
 * @param {string} wasmPath - Đường dẫn đến tệp WASM cần sử dụng.
 * @param {number|string} nbStContent - Giá trị của thẻ meta "nb-st".
 * @param {string} dataid - ID dữ liệu liên quan đến video.
 * @param {string} playKey - Khóa phát trực tiếp (play key).
 * @param {string} userlink - Đường dẫn người dùng hoặc thông tin liên quan khác.
 * @returns {Promise<string>} URL phát trực tiếp đã ký cho video.
 */
async function getSignedPlayUrl(jsPath, wasmPath, nbStContent, dataid, playKey, userlink) {
    const fullJsUrl = jsPath.startsWith("http") ? jsPath : BASE_URL + jsPath;
    const fullWasmUrl = wasmPath.startsWith("http") ? wasmPath : BASE_URL + wasmPath;

    // Kiểm tra xem có cần tải lại mã Wasm hay không
    if (!cachedWasmFactory || cachedWasmUrl !== fullWasmUrl) {
        try {
            // Tải mã JavaScript và tệp WASM đồng thời
            const [jsRes, wasmRes] = await Promise.all([
                axios.get(fullJsUrl, { headers: HEADERS, responseType: "text" }),
                axios.get(fullWasmUrl, { headers: HEADERS, responseType: "arraybuffer" })
            ]);

            // Chuẩn hóa mã JavaScript để chạy trong môi trường Node.js
            const jsCode = jsRes.data
                .replace(/import\.meta\.url/g, JSON.stringify(fullJsUrl))
                .replace(/export\s+function\s+build_play_url/g, "exports.build_play_url = function")
                .replace(/export\s+\{[^}]+\};?/g, "");

            const wasmBytes = new Uint8Array(wasmRes.data);

            // Tạo hàm factory để tạo ra các exports từ mã Wasm
            cachedWasmFactory = async (stVal) => {
                const exportsObj = {};
                
                // Tạo đối tượng giả lập cho HTMLMetaElement và Window
                function HTMLMetaElement() {}
                const fakeElements = {
                    "nb-st": Object.assign(new HTMLMetaElement(), { content: String(stVal) }),
                    "nb-plt": Object.assign(new HTMLMetaElement(), { content: String(Date.now() - 3000) })
                };

                function Window() {}
                const fakeWindow = new Window();
                fakeWindow.location = {
                    href: BASE_URL + "/",
                    hostname: "www.4kvm.tv",
                    host: "www.4kvm.tv",
                    origin: BASE_URL,
                    protocol: "https:"
                };
                fakeWindow.document = {
                    getElementById: (id) => fakeElements[id] || null,
                    location: fakeWindow.location
                };

                // Tạo sandbox cho môi trường chạy mã Wasm
                const sandbox = {
                    exports: exportsObj,
                    wasmBytes,
                    window: fakeWindow,
                    self: fakeWindow,
                    globalThis: fakeWindow,
                    document: fakeWindow.document,
                    location: fakeWindow.location,
                    HTMLMetaElement,
                    Window,
                    TextDecoder,
                    TextEncoder,
                    WebAssembly,
                    Uint8Array,
                    Int32Array,
                    DataView,
                    Date,
                    Math,
                    Error,
                    TypeError,
                    console,
                    URL
                };

                // Tạo và chạy mã Wasm trong sandbox
                vm.createContext(sandbox);
                vm.runInContext(jsCode + "\ninitSync({ module: wasmBytes });", sandbox);
                
                return exportsObj;
            };

            cachedWasmUrl = fullWasmUrl;
        } catch (e) {
            console.error("Error loading Wasm or JS:", e.message);
            throw new Error("Failed to load Wasm or JS");
        }
    }

    // Tạo và chạy mã Wasm để lấy URL phát trực tiếp
    const wasmExports = await cachedWasmFactory(nbStContent);
    
    if (!wasmExports || typeof wasmExports.build_play_url !== "function") {
        console.error("Invalid exports from Wasm:", wasmExports);
        throw new Error("Invalid exports from Wasm");
    }

    return wasmExports.build_play_url(String(dataid), String(playKey), "1080", String(userlink));
}

module.exports = { getSignedPlayUrl };
