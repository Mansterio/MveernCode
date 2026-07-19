importScripts('https://cdn.jsdelivr.net/npm/@tensorflow/tfjs@4.20.0/dist/tf.min.js');

self.onmessage = async function(e) {
    const { type, taskId, bitmap } = e.data;

    if (type === 'START') {
        try {
            self.postMessage({ type: 'STATUS', taskId, status: 'Загрузка ML-контекста TF.js', progress: 15 });
            
            await tf.ready();

            self.postMessage({ type: 'STATUS', taskId, status: 'ИИ анализирует гистограмму пикселей', progress: 45 });

            const analyzeCanvas = new OffscreenCanvas(128, 128);
            const analyzeCtx = analyzeCanvas.getContext('2d');
            analyzeCtx.drawImage(bitmap, 0, 0, 128, 128);

            const tensor = tf.browser.fromPixels(analyzeCanvas).toFloat();

            // Считаем среднее значение и стандартное отклонение
            const meanTensor = tf.mean(tensor);
            const stdTensor = tf.moments(tensor).variance.sqrt();

            const meanValue = (await meanTensor.data())[0] / 255; // Нормализуем к 0..1
            const stdValue = (await stdTensor.data())[0] / 255;

            tensor.dispose();
            meanTensor.dispose();
            stdTensor.dispose();

            // если картинка темная (mean < 0.5), повышаем яркость. 
            // Если блеклая (std < 0.2), повышем контраст.
            let brightness = 1.0;
            let contrast = 1.0;
            let saturate = 1.0;

            if (meanValue < 0.45) brightness = 1.25; // Темное фото -> делаем ярче
            if (meanValue > 0.65) brightness = 0.90; // Пересвеченное -> притемняем
            if (stdValue < 0.18) contrast = 1.30;   // Мало контраста -> добавляем
            if (stdValue > 0.30) contrast = 0.95;
            
            saturate = 1.1 + (0.5 - meanValue) * 0.4; 

            self.postMessage({ type: 'STATUS', taskId, status: 'Применение параметров через WebGL GPU', progress: 75 });

            const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
            const ctx = canvas.getContext('2d');
            
            ctx.filter = `brightness(${brightness.toFixed(2)}) contrast(${contrast.toFixed(2)}) saturate(${saturate.toFixed(2)})`;
            ctx.drawImage(bitmap, 0, 0);

            self.postMessage({ type: 'STATUS', taskId, status: 'Рендеринг завершен', progress: 95 });

            const resultBitmap = canvas.transferToImageBitmap();
            self.postMessage({ type: 'COMPLETE', taskId, resultBitmap }, [resultBitmap]);

        } catch (err) {
            self.postMessage({ type: 'ERROR', taskId, error: err.message });
        }
    }
};