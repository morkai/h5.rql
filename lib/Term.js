'use strict';

class Term
{
  /**
   * @param {string} [name]
   * @param {Array} [args]
   */
  constructor(name, args)
  {
    /**
     * @type {string|null}
     */
    this.name = name || null;

    /**
     * @type {Array}
     */
    this.args = args || [];
  }
}

module.exports = Term;
