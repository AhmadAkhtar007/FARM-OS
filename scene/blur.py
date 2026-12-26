"""Step 5. Make the small blurred copies that sit behind the glass panels."""

import cv2, numpy as np

D = "build/out/"
c = cv2.imread(D + "clouds.webp", -1).astype(np.float32)
A = c[..., 3:] / 255
for n in ("satellite", "ndvi", "soil"):
    a = cv2.resize(cv2.imread(D + n + ".webp"), (1600, 1084), interpolation=cv2.INTER_AREA).astype(np.float32)
    k = 1 if n == "satellite" else 0.12
    a = a * (1 - A * k) + c[..., :3] * A * k
    a = cv2.copyMakeBorder(a, 80, 80, 80, 80, cv2.BORDER_REPLICATE)
    a = cv2.GaussianBlur(a, (0, 0), 11.5)[80:-80, 80:-80]
    cv2.imwrite(D + f"blur-{n}.jpg", cv2.resize(a, (320, 217), interpolation=cv2.INTER_AREA), [1, 88])
