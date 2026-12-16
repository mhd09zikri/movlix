import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpHandler;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.HashMap;
import java.util.Map;

/**
 * MovlixServer — Lightweight zero-dependency Java HTTP static server for MOVLIX.
 */
public class MovlixServer {
    private static final int PORT = 8080;
    private static final Map<String, String> MIME_TYPES = new HashMap<>();

    static {
        MIME_TYPES.put(".html", "text/html; charset=UTF-8");
        MIME_TYPES.put(".css", "text/css; charset=UTF-8");
        MIME_TYPES.put(".js", "application/javascript; charset=UTF-8");
        MIME_TYPES.put(".json", "application/json; charset=UTF-8");
        MIME_TYPES.put(".svg", "image/svg+xml");
        MIME_TYPES.put(".png", "image/png");
        MIME_TYPES.put(".jpg", "image/jpeg");
        MIME_TYPES.put(".jpeg", "image/jpeg");
        MIME_TYPES.put(".webp", "image/webp");
        MIME_TYPES.put(".mp4", "video/mp4");
        MIME_TYPES.put(".webm", "video/webm");
        MIME_TYPES.put(".ico", "image/x-icon");
    }

    public static void main(String[] args) throws IOException {
        Path rootDir = Paths.get(".").toAbsolutePath().normalize();
        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/", new StaticFileHandler(rootDir));
        server.setExecutor(null);
        server.start();
        System.out.println("==========================================");
        System.out.println("  MOVLIX Server berjalan di:");
        System.out.println("  http://localhost:" + PORT);
        System.out.println("  Tekan Ctrl+C untuk berhenti.");
        System.out.println("==========================================");
    }

    static class StaticFileHandler implements HttpHandler {
        private final Path rootDir;

        StaticFileHandler(Path rootDir) {
            this.rootDir = rootDir;
        }

        @Override
        public void handle(HttpExchange exchange) throws IOException {
            String rawPath = exchange.getRequestURI().getPath();
            if (rawPath == null || rawPath.equals("/")) {
                rawPath = "/index.html";
            }

            Path target = rootDir.resolve(rawPath.substring(1)).normalize();
            if (!target.startsWith(rootDir) || !Files.exists(target) || Files.isDirectory(target)) {
                byte[] notFound = "404 Not Found".getBytes();
                exchange.sendResponseHeaders(404, notFound.length);
                try (OutputStream os = exchange.getResponseBody()) {
                    os.write(notFound);
                }
                return;
            }

            String filename = target.getFileName().toString().toLowerCase();
            String contentType = "application/octet-stream";
            for (Map.Entry<String, String> entry : MIME_TYPES.entrySet()) {
                if (filename.endsWith(entry.getKey())) {
                    contentType = entry.getValue();
                    break;
                }
            }

            byte[] data = Files.readAllBytes(target);
            exchange.getResponseHeaders().set("Content-Type", contentType);
            exchange.getResponseHeaders().set("Cache-Control", "no-cache");
            exchange.sendResponseHeaders(200, data.length);
            try (OutputStream os = exchange.getResponseBody()) {
                os.write(data);
            }
        }
    }
}
