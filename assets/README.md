# Assets

本目录存放导出所需的标准 ICC 色彩配置文件：

- `sRGB.icc`：sRGB IEC61966-2.1。
- `AdobeRGB1998.icc`：Adobe RGB (1998)。
- `DisplayP3.icc`：Display P3。

导出器始终先把内部 sRGB 图像转换到所选色彩空间，再将匹配的 ICC 配置嵌入 PNG 或 TIFF；不会仅替换色彩标签。
