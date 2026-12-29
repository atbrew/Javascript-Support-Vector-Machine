const canvas = document.getElementById('svm-canvas');
const ctx = canvas.getContext('2d');
const trainBtn = document.getElementById('train-btn');
const clearBtn = document.getElementById('clear-btn');
const statusText = document.getElementById('status');

// The trainer works on coordinates measured from the canvas centre in units of
// SCALE pixels. On raw pixels the kernel values reach hundreds of thousands, and
// training can take far too many passes to settle when the classes overlap.
const SCALE = 100;
// High enough that points a straight line can separate normally are separated.
const C = 100;
const MAX_PASSES = 20000;

const points = [];
let svmModel = null;

// Expose points for testing
if (typeof window !== 'undefined') {
    window.points = points;
}

function toTraining(x, y) {
    return [(x - canvas.width / 2) / SCALE, (y - canvas.height / 2) / SCALE];
}

function toPixels(data) {
    return [data[0] * SCALE + canvas.width / 2, data[1] * SCALE + canvas.height / 2];
}

// Returns two pixel positions on the decision boundary w.x - b = 0, or null when
// the weights are zero and there is no boundary.
function boundaryLine(model) {
    const w = [0, 0];
    for (let i = 0; i < model.examples.length; i++) {
        const y_i = model.labeller(model.examples[i]) ? 1 : -1;
        w[0] += model.alpha[i] * y_i * model.examples[i].data[0];
        w[1] += model.alpha[i] * y_i * model.examples[i].data[1];
    }
    if (Math.hypot(w[0], w[1]) < 1e-6) {
        return null;
    }

    // Divide by the larger weight, so vertical boundaries can be drawn too
    const topLeft = toTraining(0, 0);
    const bottomRight = toTraining(canvas.width, canvas.height);
    if (Math.abs(w[1]) >= Math.abs(w[0])) {
        return [topLeft[0], bottomRight[0]].map(x => toPixels([x, (model.threshold - w[0] * x) / w[1]]));
    }
    return [topLeft[1], bottomRight[1]].map(y => toPixels([(model.threshold - w[1] * y) / w[0], y]));
}

function redraw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    for (const p of points) {
        ctx.beginPath();
        ctx.arc(p.x, p.y, 5, 0, 2 * Math.PI);
        ctx.fillStyle = p.label === 1 ? 'blue' : 'red';
        ctx.fill();
    }

    if (svmModel) {
        for (let i = 0; i < svmModel.examples.length; i++) {
            if (svmModel.alpha[i] > 0) {
                // Highlight support vectors
                const p = toPixels(svmModel.examples[i].data);
                ctx.beginPath();
                ctx.arc(p[0], p[1], 10, 0, 2 * Math.PI);
                ctx.strokeStyle = 'green';
                ctx.stroke();
            }
        }

        const line = boundaryLine(svmModel);
        if (line) {
            ctx.beginPath();
            ctx.moveTo(line[0][0], line[0][1]);
            ctx.lineTo(line[1][0], line[1][1]);
            ctx.strokeStyle = 'black';
            ctx.stroke();
        }
    }
}

function addPoint(x, y) {
    const label = parseInt(document.querySelector('input[name="point-class"]:checked').value);
    points.push({ x, y, label });

    const hasPositive = points.some(p => p.label === 1);
    const hasNegative = points.some(p => p.label === -1);
    trainBtn.style.display = hasPositive && hasNegative ? 'inline-block' : 'none';

    redraw();
}

canvas.addEventListener('click', (e) => {
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    addPoint(x, y);
});

// prevent context menu on right-click
canvas.addEventListener('contextmenu', (e) => e.preventDefault());

function trainSVM() {
    const data = points.map(p => new JSMineSimpleData(toTraining(p.x, p.y), p.label === 1));
    const trainer = new JSSMOTrainer(C, MAX_PASSES);
    svmModel = trainer.train(data, jsmine_simple_label, jsmine_linear_kernel);
    if (!boundaryLine(svmModel)) {
        statusText.textContent = 'No straight line helps to separate these points.';
    } else if (!svmModel.converged) {
        statusText.textContent = 'Training stopped before it finished, so this line may not be the best one.';
    } else {
        statusText.textContent = '';
    }
    redraw();
}

trainBtn.addEventListener('click', () => {
    trainSVM();
});

clearBtn.addEventListener('click', () => {
    points.length = 0; // keep the same array, which is exposed on window
    svmModel = null;
    statusText.textContent = '';
    trainBtn.style.display = 'none';
    redraw();
});
