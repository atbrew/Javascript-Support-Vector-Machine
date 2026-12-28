const fs = require('fs');
const kernelCode = fs.readFileSync('src/jsmine_kernels.js', 'utf8');
const smoCode = fs.readFileSync('src/jsmine_smo.js', 'utf8');

eval(kernelCode);
eval(smoCode);

describe('JSSMOTrainer', () => {
  test('should correctly classify a linearly separable dataset', () => {
    const toyData = [
      new JSMineSimpleData([2, 3], true),   // +1
      new JSMineSimpleData([1, 0], false),  // -1
      new JSMineSimpleData([4, 5], true),   // +1
      new JSMineSimpleData([0, 2], false),  // -1
    ];

    const trainer = new JSSMOTrainer(10, 100); // Large C for hard margin
    const model = trainer.train(toyData, jsmine_simple_label, jsmine_linear_kernel);

    console.log('Alphas:', model.alpha);
    console.log('Threshold:', model.threshold);

    // Check that at least one alpha is non-zero
    const nonZeroAlphas = model.alpha.filter(a => a > 0);
    expect(nonZeroAlphas.length).toBeGreaterThan(0);

    // All points should be correctly classified with a margin of at least 1
    for (let i = 0; i < toyData.length; ++i) {
      const output = trainer.SVMOutput(model, i);
      const label = jsmine_simple_label(toyData[i]) ? 1 : -1;
      console.log(`Point ${i}: SVMOutput = ${output}, Label = ${label}`);
      expect(label * output).toBeGreaterThanOrEqual(0.99999);
    }
  });

  test('should correctly predict the class of new examples', () => {
    const toyData = [
      new JSMineSimpleData([2, 3], true),   // +1
      new JSMineSimpleData([1, 0], false),  // -1
      new JSMineSimpleData([4, 5], true),   // +1
      new JSMineSimpleData([0, 2], false),  // -1
    ];

    const trainer = new JSSMOTrainer(10, 100);
    const model = trainer.train(toyData, jsmine_simple_label, jsmine_linear_kernel);

    // Test new examples
    const newExample1 = new JSMineSimpleData([2.5, 3.5], true); // Should be +1
    const newExample2 = new JSMineSimpleData([0.5, 1.5], false); // Should be -1
    const newExample3 = new JSMineSimpleData([10, 10], true); // Should be +1
    const newExample4 = new JSMineSimpleData([-1, -1], false); // Should be -1

    expect(trainer.predict(model, newExample1)).toBe(1);
    expect(trainer.predict(model, newExample2)).toBe(-1);
    expect(trainer.predict(model, newExample3)).toBe(1);
    expect(trainer.predict(model, newExample4)).toBe(-1);
  });

  const example = ([x, y, label]) => new JSMineSimpleData([x, y], label === 1);

  // Relative gap between the primal and dual objectives. It is 0 only for the
  // optimal solution, so it checks the answer without needing a second solver.
  function dualityGap(model, C) {
    const trainer = new JSSMOTrainer(C, 1);
    let norm = 0, alphaSum = 0, loss = 0;
    model.examples.forEach((e, i) => {
      const y = e.label ? 1 : -1;
      const output = trainer.SVMOutput(model, i);
      norm += model.alpha[i] * y * (output + model.threshold);
      alphaSum += model.alpha[i];
      loss += Math.max(0, 1 - y * output);
    });
    const primal = norm / 2 + C * loss;
    return (primal - (alphaSum - norm / 2)) / primal;
  }

  test('should reach the optimum when the classes overlap', () => {
    const data = [
      [1, 1, 1], [2, 1.5, 1], [-0.5, 0.2, 1], [1.5, -0.5, 1], [-1.2, -0.3, 1],
      [-1, -1, -1], [-2, -0.5, -1], [0.6, 0.1, -1], [-1.5, 1, -1], [1.1, 0.4, -1],
    ].map(example);
    const model = new JSSMOTrainer(1, 1000).train(data, jsmine_simple_label, jsmine_linear_kernel);

    expect(model.converged).toBe(true);
    expect(dualityGap(model, 1)).toBeLessThan(0.01);
  });

  test('should use both alphas when opposite labels share a position', () => {
    const data = [[1, 1, 1], [1, 1, -1]].map(example);
    const model = new JSSMOTrainer(1, 100).train(data, jsmine_simple_label, jsmine_linear_kernel);

    expect(model.alpha).toEqual([1, 1]);
  });

  test('should keep the error cache equal to the real errors', () => {
    const data = [[2, 3, 1], [1, 0, -1], [4, 5, 1], [0, 2, -1], [1, 1, 1]].map(example);
    const trainer = new JSSMOTrainer(1, 1000);
    const model = trainer.train(data, jsmine_simple_label, jsmine_linear_kernel);

    data.forEach((e, i) => {
      expect(model.errors[i]).toBeCloseTo(trainer.SVMOutput(model, i) - (e.label ? 1 : -1), 8);
    });
  });

  test('should report when it runs out of passes', () => {
    const data = [[2, 3, 1], [1, 0, -1], [4, 5, 1], [0, 2, -1]].map(example);
    const model = new JSSMOTrainer(10, 1).train(data, jsmine_simple_label, jsmine_linear_kernel);

    expect(model.converged).toBe(false);
  });
});
