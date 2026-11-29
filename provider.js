const RENDER_4KVM = "https://onrender.com";

/**
 * Lấy danh sách các stream cho một phim hoặc tập cụ thể.
 *
 * @param {string|object} tmdbId - ID của phim từ TMDB, có thể là chuỗi hoặc đối tượng chứa thông tin chi tiết.
 * @param {string} mediaType - Loại nội dung: "movie" hoặc "series".
 * @param {number|string} seasonNum - Số mùa (chỉ áp dụng cho series).
 * @param {number|string} episodeNum - Số tập (chỉ áp dụng cho series).
 * @returns {Promise<Array>} Danh sách các stream với thông tin chi tiết.
 */
async function getStreams(tmdbId, mediaType = "movie", seasonNum = 1, episodeNum = 1) {
    try {
        // Xác định ID và loại nội dung
        let rawId = String(tmdbId || "");
        let type = mediaType;
        let seasonTarget = parseInt(String(seasonNum || "1").replace(/\D/g, ""), 10) || 1;
        let epTarget = parseInt(String(episodeNum || "1").replace(/\D/g, ""), 10) || 1;

        // Nếu tmdbId là một đối tượng chứa thông tin chi tiết
        if (tmdbId && typeof tmdbId === "object" && tmdbId.id) {
            rawId = String(tmdbId.id);
            type = tmdbId.type || mediaType;
            seasonTarget = parseInt(String(tmdbId.season || seasonNum || "1").replace(/\D/g, ""), 10) || 1;
            epTarget = parseInt(String(tmdbId.episode || episodeNum || "1").replace(/\D/g, ""), 10) || 1;
        }

        // Lấy phần ID cơ bản từ rawId
        const baseId = rawId.split(":").shift().trim();
        if (!baseId) return [];

        // Nếu rawId chứa dấu chấm phẩy (":") để phân cách thông tin mùa và tập
        if (rawId.includes(":")) {
            const parts = rawId.split(":");
            if (parts[1] && !isNaN(parseInt(parts[1], 10))) seasonTarget = parseInt(parts[1], 10);
            if (parts[2] && !isNaN(parseInt(parts[2], 10))) epTarget = parseInt(parts[2], 10);
        }

        // Xác định loại nội dung và đường dẫn tương ứng
        const isMovie = (type === "movie");
        const typePath = isMovie ? "movie" : "series";
        const queryId = isMovie ? baseId : `${baseId}:${seasonTarget}:${epTarget}`;

        // Gửi yêu cầu đến API để lấy danh sách stream
        const res = await fetch(`${RENDER_4KVM}/stream/${typePath}/${encodeURIComponent(queryId)}.json`);
        const json = await res.json();
        const streams = (json && json.streams) || [];

        // Xử lý và trả về danh sách các stream với thông tin chi tiết
        return streams.map(s => ({
            name: s.name || "4KVM 1080p",
            title: s.title || "4KVM HLS",
            url: s.url,
            quality: "1080p",
            provider: "4KVM",
            headers: (s.behaviorHints && s.behaviorHints.proxyHeaders && s.behaviorHints.proxyHeaders.request) || {
                "Origin": "https://4kvm.tv",
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"
            }
        }));
    } catch (e) {
        // Trả về danh sách rỗng nếu có lỗi xảy ra
        return [];
    }
}

// Nếu được chạy trong môi trường Node.js, xuất hàm getStreams để sử dụng bên ngoài
if (typeof module !== "undefined" && module.exports) {
    module.exports = { getStreams };
}
