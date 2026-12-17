'use strict';

const Term = require('./Term');
const stringSerializer = require('./serializers/stringSerializer');

class Query
{
  constructor()
  {
    /**
     * @type {Term}
     */
    this.selector = new Term('and');

    /**
     * @type {Object.<string, boolean>}
     */
    this.fields = {};

    /**
     * @type {number}
     */
    this.skip = 0;

    /**
     * @type {number}
     */
    this.limit = -1;

    /**
     * @type {Object.<string, number>}
     */
    this.sort = {};
  }

  /**
   * @param {object} obj
   * @param {object} [obj.selector]
   * @param {Object.<string, boolean>} [obj.fields]
   * @param {number} [obj.skip]
   * @param {number} [obj.limit]
   * @param {Object.<string, number>} [obj.sort]
   * @returns {Query}
   */
  static fromObject(obj)
  {
    if (obj instanceof Query)
    {
      return obj;
    }

    const query = new Query();

    if (!obj)
    {
      return query;
    }

    if (obj.selector)
    {
      query.selector = obj.selector;
    }

    if (obj.fields)
    {
      query.fields = obj.fields;
    }

    if (obj.skip)
    {
      query.skip = obj.skip;
    }

    if (obj.limit)
    {
      query.limit = obj.limit;
    }

    if (obj.sort)
    {
      query.sort = obj.sort;
    }

    return query;
  }

  /**
   * @param {object} [options]
   * @returns {string}
   */
  toString(options)
  {
    return stringSerializer.fromQuery(this, options);
  }

  /**
   * @returns {boolean}
   */
  isEmpty()
  {
    return this.skip === 0
      && this.limit === -1
      && Object.keys(this.fields).length === 0
      && Object.keys(this.sort).length === 0
      && this.selector.args.length === 0;
  }
}

module.exports = Query;
