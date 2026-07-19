class ImageEnhancerAPI {
    constructor() {
        this.worker = new Worker('worker.js');
        this.tasks = new Map();
        
        this.worker.onmessage = (e) => {
            const { type, taskId, status, progress, resultBitmap, error } = e.data;
            
            if (!this.tasks.has(taskId)) return;
            const task = this.tasks.get(taskId);

            if (type === 'STATUS') {
                task.status = status;
                task.progress = progress;
                this._dispatchEvent('statusChange', { taskId, status, progress });
            }

            if (type === 'COMPLETE') {
                task.status = 'Выполнено';
                task.progress = 100;
                task.result = resultBitmap;
                this._dispatchEvent('statusChange', { taskId, status: 'Выполнено', progress: 100 });
                if (task.resolve) task.resolve(resultBitmap);
            }

            if (type === 'ERROR') {
                task.status = 'Ошибка';
                if (task.reject) task.reject(error);
            }
        };
    }

    async startTask(file) {
        const taskId = 'task_' + Math.random().toString(36).substr(2, 9);
        const bitmap = await createImageBitmap(file);
        
        this.tasks.set(taskId, {
            id: taskId,
            status: 'В очереди',
            progress: 0,
            result: null,
            resolve: null,
            reject: null
        });

        this.worker.postMessage({ type: 'START', taskId, bitmap }, [bitmap]);
        return taskId;
    }

    getStatus(taskId) {
        if (!this.tasks.has(taskId)) return null;
        const task = this.tasks.get(taskId);
        return { status: task.status, progress: task.progress };
    }

    cancelTask(taskId) {
        if (this.tasks.has(taskId)) {
            this.tasks.delete(taskId);
            this.worker.terminate();
            this.worker = new Worker('worker.js');
            return { success: true, message: 'Задача успешно прервана' };
        }
        return { success: false, message: 'Задача не найдена' };
    }

    async getResultImage(taskId) {
        return new Promise((resolve, reject) => {
            if (!this.tasks.has(taskId)) reject('Задача не существует');
            const task = this.tasks.get(taskId);
            if (task.result) {
                resolve(task.result);
            } else {
                task.resolve = resolve;
                task.reject = reject;
            }
        });
    }

    _dispatchEvent(eventName, detail) {
        const event = new CustomEvent(eventName, { detail });
        window.dispatchEvent(event);
    }
}

const Enhancer = new ImageEnhancerAPI();
let activeTaskId = null;

window.addEventListener('statusChange', (e) => {
    const { taskId, status, progress } = e.detail;
    if (taskId !== activeTaskId) return;

    document.getElementById('statusText').innerText = `${status}...`;
    document.getElementById('progressBar').style.width = `${progress}%`;
});

document.getElementById('fileInput').addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;

    document.getElementById('statusBox').style.display = 'block';
    document.getElementById('cancelBtn').style.display = 'inline-block';
    document.getElementById('resultCard').style.display = 'none';
    document.getElementById('progressBar').style.width = '0%';

    activeTaskId = await Enhancer.startTask(file);

    try {
        const finalBitmap = await Enhancer.getResultImage(activeTaskId);
        
        const canvas = document.createElement('canvas');
        canvas.width = finalBitmap.width;
        canvas.height = finalBitmap.height;
        canvas.getContext('2d').drawImage(finalBitmap, 0, 0);
        
        const imgUrl = canvas.toDataURL('image/jpeg');
        const imgEl = document.getElementById('resultImage');
        imgEl.src = imgUrl;
        imgEl.style.display = 'block';
        document.getElementById('resultCard').style.display = 'block';
        
        document.getElementById('downloadBtn').onclick = () => {
            const link = document.createElement('a');
            link.download = 'enhanced_' + file.name;
            link.href = imgUrl;
            link.click();
        };

        document.getElementById('cancelBtn').style.display = 'none';
    } catch (err) {
        console.log('Обработка прервана:', err);
    }
});

document.getElementById('cancelBtn').addEventListener('click', () => {
    if (activeTaskId) {
        const res = Enhancer.cancelTask(activeTaskId);
        alert(res.message);
        document.getElementById('statusBox').style.display = 'none';
        document.getElementById('cancelBtn').style.display = 'none';
        activeTaskId = null;
    }
});