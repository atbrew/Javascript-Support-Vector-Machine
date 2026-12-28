const fs = require('fs');
const path = require('path');

const html = fs.readFileSync(path.resolve(__dirname, '../interactive/index.html'), 'utf8');

describe('Interactive SVM Page', () => {
    beforeEach(() => {
        document.documentElement.innerHTML = html.toString();
    });

    it('should have radio buttons for selecting point class', () => {
        const radioX = document.getElementById('radio-x');
        const radioO = document.getElementById('radio-o');
        expect(radioX).not.toBeNull();
        expect(radioO).not.toBeNull();
    });

    it('should place a point with the correct class when canvas is clicked', () => {
        // Load main.js to attach event listeners
        require('../interactive/main.js');

        const radioO = document.getElementById('radio-o');
        radioO.checked = true;

        const canvas = document.getElementById('svm-canvas');
        const clickEvent = new MouseEvent('click', {
            clientX: 100,
            clientY: 150,
        });
        canvas.dispatchEvent(clickEvent);

        // Access points from the window object for testing
        const points = window.points;
        expect(points.length).toBe(1);
        expect(points[0].label).toBe(-1);
    });

    describe('training', () => {
        let moves;

        beforeEach(() => {
            jest.resetModules();
            // The page loads the library as plain scripts, so put it on the global scope
            const source = ['jsmine_kernels.js', 'jsmine_smo.js']
                .map(f => fs.readFileSync(path.resolve(__dirname, '../src', f), 'utf8')).join('\n');
            Object.assign(global, new Function(source +
                '; return { JSSMOTrainer, JSMineSimpleData, jsmine_simple_label, jsmine_linear_kernel };')());
            require('../interactive/main.js');

            moves = [];
            const ctx = document.getElementById('svm-canvas').getContext('2d');
            jest.spyOn(ctx, 'moveTo').mockImplementation((x, y) => moves.push([x, y]));
            jest.spyOn(ctx, 'lineTo').mockImplementation((x, y) => moves.push([x, y]));
        });

        function place(points) {
            for (const [x, y, label] of points) {
                document.getElementById(label === 1 ? 'radio-x' : 'radio-o').checked = true;
                document.getElementById('svm-canvas')
                    .dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y }));
            }
            document.getElementById('train-btn').click();
        }

        // Points on the wrong side of the drawn line, whichever way round it is
        function wrongSide(points) {
            const [[x1, y1], [x2, y2]] = moves;
            const wrong = points.filter(([x, y, label]) =>
                label * ((x2 - x1) * (y - y1) - (y2 - y1) * (x - x1)) <= 0).length;
            return Math.min(wrong, points.length - wrong);
        }

        it('should draw a vertical boundary', () => {
            place([[200, 300, 1], [600, 300, -1]]);
            expect(moves).toEqual([[400, 0], [400, 600]]);
        });

        it('should draw a sensible line when the classes overlap', () => {
            const points = [
                [281, 354, -1], [429, 341, 1], [390, 288, -1], [443, 262, 1],
                [289, 266, -1], [462, 346, 1], [435, 146, -1], [423, 248, 1],
                [407, 322, -1], [384, 224, 1], [345, 388, -1], [469, 184, 1],
            ];
            place(points);
            // Any line must miss at least one of these; the unfinished training missed half
            expect(wrongSide(points)).toBeLessThanOrEqual(1);
            expect(document.getElementById('status').textContent).toBe('');
        });

        it('should explain when there is no line to draw', () => {
            place([[300, 300, 1], [300, 300, -1]]);
            expect(moves).toEqual([]);
            expect(document.getElementById('status').textContent).toMatch(/No straight line/);
        });

        it('should empty the exposed points when cleared', () => {
            place([[200, 300, 1], [600, 300, -1]]);
            document.getElementById('clear-btn').click();
            expect(window.points.length).toBe(0);
        });
    });
});
