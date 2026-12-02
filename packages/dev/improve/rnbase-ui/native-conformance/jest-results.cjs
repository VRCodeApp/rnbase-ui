module.exports = function omitCyclicMatcherDetails(results) {
  for (const suite of results.testResults) {
    for (const assertion of suite.testResults) {
      // Matcher details can retain test renderer instances with circular parent references.
      // Jest has already formatted their messages for both the reporter and the audit.
      assertion.failureDetails = [];
    }
  }
  return results;
};
