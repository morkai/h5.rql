'use strict';

const Term = require('./Term');
const valueConverters = require('./valueConverters');

/**
 * @const
 * @type {RegExp}
 */
const validCharactersRegExp = /^[+*$\-:\w%._!'~]$/;

/**
 * @const
 * @type {RegExp}
 */
const slashedArraysRegExp = /[+*$\-:\w%._!'~]*\/[+*$\-:\w%._!'~/]*/g;

/**
 * @const
 * @type {RegExp}
 */
const fiqlRegExp = /(\([+*$\-:\w%._,]+\)|[+*$\-:\w%._]*|)([<>!]?=(?:\w*=)?|>|<)(\([+*$\-:\w%._,!'~]*\)|[+*$\-:\w%._!'~]*|)/g;

/**
 * @const
 * @type {Object.<string, string>}
 */
const operatorMap = {
  '=': 'eq',
  '==': 'eq',
  '>': 'gt',
  '>=': 'ge',
  '<': 'lt',
  '<=': 'le',
  '!=': 'ne'
};

class ParserOptions
{
  /**
   * @param {object} [options]
   * @param {boolean} [options.jsonQueryCompatible]
   * @param {boolean} [options.fiqlCompatible]
   * @param {boolean} [options.allowSlashedArrays]
   * @param {boolean} [options.allowEmptyValues]
   * @param {function(string, Parser): *} [options.defaultValueConverter]
   * @param {Array.<string>} [options.specialTerms]
   * @param {*} [options.emptyValue]
   */
  constructor(options)
  {
    if (typeof options !== 'object' || options === null)
    {
      options = {};
    }

    /**
     * @type {boolean}
     */
    this.jsonQueryCompatible = options.jsonQueryCompatible === true;

    /**
     * @type {boolean}
     */
    this.fiqlCompatible = options.fiqlCompatible === undefined ? true : (options.fiqlCompatible === true);

    /**
     * @type {boolean}
     */
    this.allowSlashedArrays = options.allowSlashedArrays === true;

    /**
     * @type {boolean}
     */
    this.allowEmptyValues = options.allowEmptyValues === true;

    /**
     * @type {function}
     */
    this.defaultValueConverter = typeof options.defaultValueConverter === 'function'
      ? options.defaultValueConverter
      : valueConverters.default;

    /**
     * @type {Array.<string>}
     */
    this.specialTerms = Array.isArray(options.specialTerms) ? options.specialTerms : [];

    /**
     * @type {*}
     */
    this.emptyValue = Object.prototype.hasOwnProperty.call(options, 'emptyValue') ? options.emptyValue : '';
  }
}

class Parser
{
  /**
   * @param {ParserOptions} [options]
   */
  constructor(options)
  {
    /**
     * @type {ParserOptions}
     */
    this.options = options instanceof ParserOptions ? options : new ParserOptions(options);
  }

  /**
   * @param {string} input
   * @param {object=} specialTerms
   * @returns {Term}
   * @throws {Error}
   */
  parse(input, specialTerms)
  {
    const collectSpecialTerms = typeof specialTerms === 'object' && specialTerms !== null;
    const specialTermsNames = this.options.specialTerms;

    let token = null;
    let term = new Term();
    const termsStack = [];
    let noValue = true;

    if (this.options.jsonQueryCompatible)
    {
      input = this.makeJsonQueryCompatible(input);
    }

    if (this.options.allowSlashedArrays)
    {
      input = this.convertSlashedArrays(input);
    }

    if (this.options.fiqlCompatible)
    {
      input = this.convertFiql(input);
    }

    for (let i = 0, l = input.length; i < l; ++i)
    {
      const chr = input[i];

      switch (chr)
      {
        case '(':
          termsStack.push(term);

          term = new Term(token);

          if (collectSpecialTerms
            && token !== null
            && specialTermsNames.indexOf(token) !== -1)
          {
            delete specialTerms[token];
            specialTerms[token] = term.args;
          }

          token = null;
          noValue = true;

          break;

        case ',':
          if (noValue === false)
          {
            if (this.options.allowEmptyValues)
            {
              token = this.options.emptyValue;
            }
            else
            {
              throw new Error(`Empty value at position ${i} is not allowed.`);
            }
          }

          if (token !== null)
          {
            term.args.push(this.convertStringToValue(token));

            token = null;
          }

          noValue = false;

          break;

        case ')':
        {
          if (token !== null)
          {
            term.args.push(this.convertStringToValue(token));

            token = null;
          }

          const arg = term.name === null ? term.args : term;

          term = termsStack.pop();
          term.args.push(arg);

          noValue = true;

          break;
        }

        case '&':
        case '|':
        {
          const conjunction = chr === '&' ? 'and' : 'or';

          if (term.name !== null && term.name !== conjunction)
          {
            throw new Error(
              `Can not mix conjunctions within a group at position ${i}, use parenthesises around each set of the same conjunctions (& and |)`
            );
          }

          term.name = chr === '&' ? 'and' : 'or';

          if (token !== null)
          {
            term.args.push(this.convertStringToValue(token));

            token = null;
          }

          break;
        }

        default:
          if (!validCharactersRegExp.test(chr))
          {
            throw new Error(`Invalid character at position ${i}: '${chr}' (${chr.charCodeAt(0)})`);
          }

          if (token === null)
          {
            token = chr;
          }
          else
          {
            token += chr;
          }

          noValue = true;

          break;
      }
    }

    if (token !== null)
    {
      term.args.push(this.convertStringToValue(token));
    }

    if (term.name === null)
    {
      term.name = 'and';
    }

    if (term.name === 'and'
      && term.args.length === 1
      && term.args[0] instanceof Term
      && term.args[0].name === 'and')
    {
      term = term.args[0];
    }

    return term;
  }

  /**
   * @private
   * @param {string} input
   * @returns {string}
   */
  makeJsonQueryCompatible(input)
  {
    return input
      .replace(/%3C=/g, '=le=')
      .replace(/%3E=/g, '=ge=')
      .replace(/%3C/g, '=lt=')
      .replace(/%3E/g, '=gt=');
  }

  /**
   * Converts slash delimited text to arrays.
   *
   * @private
   * @param {string} input
   * @returns {string}
   */
  convertSlashedArrays(input)
  {
    if (input.indexOf('/') !== -1)
    {
      return input.replace(slashedArraysRegExp, slashed => `(${slashed.replace(/\//g, ',')})`);
    }

    return input;
  }

  /**
   * @private
   * @param {string} input
   * @returns {string}
   */
  convertFiql(input)
  {
    return input.replace(fiqlRegExp, (_, property, operator, value) =>
    {
      if (operator.length < 3)
      {
        operator = operatorMap[operator];
      }
      else
      {
        operator = operator.substring(1, operator.length - 1);
      }

      return `${operator}(${property},${value})`;
    });
  }

  /**
   * @private
   * @param {string} str
   * @returns {string}
   */
  convertStringToValue(str)
  {
    let converter;
    const colonPos = str.indexOf(':');

    if (colonPos !== -1)
    {
      const converterName = str.slice(0, colonPos);

      converter = valueConverters[converterName];

      if (typeof converter === 'undefined')
      {
        throw new Error(`Unknown value converter: ${converterName}`);
      }

      str = str.slice(colonPos + 1);
    }
    else
    {
      converter = this.options.defaultValueConverter;
    }

    return converter(str, this);
  }
}

module.exports = Parser;
module.exports.Options = ParserOptions;
